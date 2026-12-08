import type { League, LeagueStanding, LeagueSeasonResult, LeagueSeasonEndedEvent, PendingStructural } from '@token-derby/shared';
import { computeNextDivisions, seasonPrizeXp, leagueXpMultiplier, byStanding, buildSeasonStandings } from '@token-derby/shared';
import { getLeagueSeason, ensureLeagueSeason, markSeasonComplete } from '../db/league-seasons.js';
import { listSeasonStandings, listSeasonParticipants, ensureStanding, tryMarkPrizeAwarded } from '../db/league-standings.js';
import { putSeasonResultIfAbsent } from '../db/league-results.js';
import { commitRollover } from '../db/leagues.js';
import { listRacesByOrgId } from '../db/races.js';
import { getOrganisationById, listOrgMemberIds } from '../db/organisations.js';
import { finaliseRace } from './finalise-race.js';
import { sendOrgWebhook } from './webhook.js';
import { sendOrgSlack } from './slack/send.js';
import { awardHorseXp } from '../db/stable.js';
import { achievementsLive } from '../achievements/flag.js';
import { loadRolloverCtx, recordLeagueAchievements } from '../achievements/league-checks.js';
import { recordSeasonTrophies } from '../trophies/record.js';
import { randomUUID } from 'node:crypto';

// Roll a league's current season over if its final fixture has ended. Idempotent
// prep (force-finalise, mark-then-award prizes, put-if-absent seed + summary) then
// one conditional commit (bump current_season, apply+clear pending_structural).
// Returns true iff this call performed the commit.
export async function rolloverDueLeague(league: League, now: Date): Promise<boolean> {
  const org_id = league.org_id;
  const season = league.current_season;

  const seasonRow = await getLeagueSeason(org_id, season);
  if (!seasonRow || seasonRow.status !== 'active') return false;
  if (!seasonRow.final_fixture_end || now.getTime() < Date.parse(seasonRow.final_fixture_end)) return false;

  // 1. Force-finalise every fixture of this season (idempotent; runs scoreLeagueRace).
  const races = (await listRacesByOrgId(org_id)).filter(
    (r) => r.league_id === org_id && r.league_season === season,
  );
  for (const race of races) {
    if (!race.ended_at) await finaliseRace(race, now);
  }

  // Final standings (complete now that all fixtures are finalised).
  const standings = await listSeasonStandings(org_id, season);

  // Next-season shape = pending merged over current; shapeChanged = divisions/boundaries edited.
  const pending = league.pending_structural ?? null;
  const nextDivisionsCfg = pending?.divisions ?? league.divisions;
  const nextBoundaries = pending?.boundaries ?? league.boundaries;
  const shapeChanged = !!(pending?.divisions || pending?.boundaries);
  const nextDivision = computeNextDivisions({
    standings, divisions: nextDivisionsCfg, boundaries: nextBoundaries, season, shapeChanged,
  });

  // 2. Award prizes (mark-then-award). Gate is per-season, whole-league.
  const gate = leagueXpMultiplier(standings.length);
  const byDivision = new Map<number, LeagueStanding[]>();
  for (const s of standings) {
    const arr = byDivision.get(s.division) ?? [];
    arr.push(s);
    byDivision.set(s.division, arr);
  }
  for (const [division, rowsUnsorted] of byDivision) {
    const rows = rowsUnsorted.slice().sort(byStanding);
    const fieldSize = rows.length;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]!;
      const nd = nextDivision.get(row.stable_horse_id) ?? division;
      const xp = seasonPrizeXp({
        rank: i + 1, fieldSize, isTopFlight: division === 1, promoted: nd < division, gateMultiplier: gate,
      });
      if (xp > 0 && (await tryMarkPrizeAwarded(org_id, season, division, row.stable_horse_id))) {
        await awardHorseXp(row.user_id, row.stable_horse_id, xp);
      }
    }
  }

  // 3. Seed the next season (put-if-absent per row + season row).
  //
  // Two culls, deliberately scoped to this loop and nowhere else. `standings`
  // describes a season that has already been raced, so filtering it at source
  // would retroactively rewrite it: the anti-farm gate above, the per-division
  // field size used for prize XP, the promoted/relegated summary and the
  // league.season.ended payload all read the full list on purpose.
  const members = new Set(await listOrgMemberIds(org_id));
  const raced = await listSeasonParticipants(org_id, season);
  // The division the horse SAT IN this season, not its computed next division —
  // an idle horse higher up is relegated on points as normal and only becomes
  // cullable at the following rollover, once it has reached the bottom.
  const bottom = league.divisions.length;
  const nextSeason = season + 1;
  await ensureLeagueSeason(org_id, nextSeason);
  for (const s of standings) {
    // A removed member's horse cannot score (scoreLeagueRace filters on the same
    // membership list) and cannot enter (join-race blocks it), so seeding it
    // would carry a permanent 0-point ghost into every future season.
    if (!members.has(s.user_id)) continue;
    // Idle in the bottom division → not carried forward. Nothing is lost:
    // scoreLeagueRace's new-entrant path re-adds it at the bottom division the
    // moment it races again. "Idle" is an empty scored_rounds set, never
    // `points > 0` — last place can legitimately score nothing having raced.
    if (s.division >= bottom && !raced.has(s.stable_horse_id)) continue;
    const nd = nextDivision.get(s.stable_horse_id) ?? s.division;
    await ensureStanding({
      org_id, season: nextSeason, division: nd,
      stable_horse_id: s.stable_horse_id, horse_name: s.horse_name,
      user_id: s.user_id, user_name: s.user_name,
      points: 0, season_tokens: 0, entered_at: now.toISOString(),
    });
  }

  // 4. Season summary (put-if-absent). Champion = division-1 rank-1; per-division winners.
  const promoted: string[] = [];
  const relegated: string[] = [];
  for (const s of standings) {
    const nd = nextDivision.get(s.stable_horse_id) ?? s.division;
    if (nd < s.division) promoted.push(s.stable_horse_id);
    else if (nd > s.division) relegated.push(s.stable_horse_id);
  }
  const division_champions: LeagueSeasonResult['division_champions'] = [];
  for (let d = 1; d <= league.divisions.length; d++) {
    const rows = (byDivision.get(d) ?? []).slice().sort(byStanding);
    const top = rows[0];
    if (top) division_champions.push({ division: d, name: league.divisions[d - 1]!.name, stable_horse_id: top.stable_horse_id, horse_name: top.horse_name });
  }
  // Season champion = winner of the highest populated flight (division 1 in
  // steady state; the single bottom pool in season 1, where higher divisions are
  // empty). NOT the global points leader: points are scored by within-division
  // rank, so a dominant lower division can out-point the top flight. Scan divisions in
  // order and take the first populated one's leader (same horse as
  // division_champions[0], but carrying points/user_name for the summary).
  const championStanding = (() => {
    for (let d = 1; d <= league.divisions.length; d++) {
      const rows = (byDivision.get(d) ?? []).slice().sort(byStanding);
      if (rows.length > 0) return rows[0]!;
    }
    return undefined;
  })();
  await putSeasonResultIfAbsent({
    org_id, season,
    champion: championStanding
      ? {
          stable_horse_id: championStanding.stable_horse_id,
          horse_name: championStanding.horse_name,
          user_name: championStanding.user_name,
          points: championStanding.points,
        }
      : null,
    division_champions, promoted, relegated,
    division_names: league.divisions.map((d) => d.name),
    finished_at: now.toISOString(),
  });

  try {
    const org = await getOrganisationById(org_id);
    await recordSeasonTrophies({
      org_id,
      org_name: org?.org_name ?? '',
      result: { season, division_champions, finished_at: now.toISOString() },
      standings,
    });
  } catch (err) {
    console.error('[rollover] season trophies failed', { org_id, season, error: err });
  }

  if (achievementsLive()) {
    try {
      const ctx = await loadRolloverCtx(league, season);
      if (ctx) await recordLeagueAchievements(ctx, { pay_xp: true });
    } catch (err) {
      console.error('[rollover] league achievements failed', { org_id, season, error: err });
    }
  }

  // 5. Commit: bump season + apply/clear pending (conditional on still being `season`).
  const applied: PendingStructural | null = pending;
  const committed = await commitRollover(org_id, season, applied);
  if (committed) {
    await markSeasonComplete(org_id, season);
    // Fire the season-ended webhook once — only the tick that won the commit gets
    // here. Best-effort: a failure here must not affect the (already-committed)
    // rollover, so it's isolated in its own try/catch.
    try {
      const org = await getOrganisationById(org_id);
      if (org?.webhook_url || org?.slack) {
        const move = (pred: (from: number, to: number) => boolean) =>
          standings.flatMap((s) => {
            const to = nextDivision.get(s.stable_horse_id) ?? s.division;
            return pred(s.division, to)
              ? [{ stable_horse_id: s.stable_horse_id, horse_name: s.horse_name, user_name: s.user_name, from_division: s.division, to_division: to }]
              : [];
          });
        const payload: LeagueSeasonEndedEvent = {
          event: 'league.season.ended',
          delivery_id: randomUUID(),
          sent_at: now.toISOString(),
          organisation: { org_id: org.org_id, org_name: org.org_name },
          league: {
            season,
            next_season: season + 1,
            races_per_season: league.races_per_season,
            champion: championStanding
              ? { stable_horse_id: championStanding.stable_horse_id, horse_name: championStanding.horse_name, user_name: championStanding.user_name, points: championStanding.points }
              : null,
            standings: buildSeasonStandings({
              org_name: org.org_name,
              divisions: league.divisions,
              boundaries: league.boundaries,
              races_per_season: league.races_per_season,
              season,
              round: league.races_per_season,
              standings,
            }),
            promoted: move((from, to) => to < from),
            relegated: move((from, to) => to > from),
          },
        };
        await sendOrgWebhook(org, 'league.season.ended', payload);
        await sendOrgSlack(org, 'league.season.ended', payload);
      }
    } catch (err) {
      if (typeof process === 'undefined' || process.env.NODE_ENV !== 'production') {
        console.warn('[rollover] season-ended webhook failed', err);
      }
    }
  }
  return committed;
}
