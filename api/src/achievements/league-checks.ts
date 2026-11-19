import {
  byStanding, leaguePoints, leagueXpMultiplier,
  type AchievementId, type League, type LeagueSeasonResult, type LeagueStanding,
} from '@token-derby/shared';
import { getSeasonResult, tryMarkUserAchievementsRecorded, unmarkUserAchievementsRecorded } from '../db/league-results.js';
import { listSeasonStandings } from '../db/league-standings.js';
import { listHorses } from '../db/horses.js';
import { listRacesByOrgId } from '../db/races.js';
import { applyGrants } from './apply.js';
import type { FinishedHorse } from './context.js';

export type RolloverCtx = {
  league: League;
  result: LeagueSeasonResult;
  previous: LeagueSeasonResult | null;
  standings: LeagueStanding[];
  fixtures: FinishedHorse[][];
};

export type LeagueUserGrants = { stable_horse_id: string; grants: Partial<Record<AchievementId, number>> };

function byDivision(standings: LeagueStanding[]): Map<number, LeagueStanding[]> {
  const out = new Map<number, LeagueStanding[]>();
  for (const s of standings) {
    const arr = out.get(s.division) ?? [];
    arr.push(s);
    out.set(s.division, arr);
  }
  return out;
}

// Division 1 next season: stayed up, or came up from 2. Season 1 seeds the single pool by cap.
function reachesTopFlight(
  ctx: RolloverCtx, s: LeagueStanding, promoted: Set<string>, relegated: Set<string>,
): boolean {
  if (ctx.result.season === 1) {
    const rank = ctx.standings.filter((o) => o.division === s.division).sort(byStanding)
      .findIndex((o) => o.stable_horse_id === s.stable_horse_id);
    return s.division > 1 && promoted.has(s.stable_horse_id) && rank < (ctx.league.divisions[0]?.cap ?? 0);
  }
  return (s.division === 1 && !relegated.has(s.stable_horse_id)) || (s.division === 2 && promoted.has(s.stable_horse_id));
}

// Horses in the relegation zone of their division before the final fixture.
function zoneBeforeFinal(ctx: RolloverCtx): Set<string> {
  const zone = new Set<string>();
  const earlier = ctx.fixtures.slice(0, -1);
  if (earlier.length === 0) return zone;
  const divOf = new Map(ctx.standings.map((s) => [s.stable_horse_id, s.division]));
  const points = new Map<string, number>();
  const tokens = new Map<string, number>();
  for (const fixture of earlier) {
    const buckets = new Map<number, FinishedHorse[]>();
    for (const h of fixture) {
      const d = h.stable_horse_id ? divOf.get(h.stable_horse_id) : undefined;
      if (d === undefined) continue;
      const arr = buckets.get(d) ?? [];
      arr.push(h);
      buckets.set(d, arr);
    }
    for (const bucket of buckets.values()) {
      bucket.sort((a, b) => b.final_scored_tokens - a.final_scored_tokens
        || new Date(a.joined_at).getTime() - new Date(b.joined_at).getTime());
      bucket.forEach((h, i) => {
        const id = h.stable_horse_id!;
        points.set(id, (points.get(id) ?? 0) + leaguePoints(i + 1));
        tokens.set(id, (tokens.get(id) ?? 0) + h.final_scored_tokens);
      });
    }
  }
  const relegated = new Set(ctx.result.relegated);
  for (const rows of byDivision(ctx.standings).values()) {
    const n = rows.filter((r) => relegated.has(r.stable_horse_id)).length;
    if (n === 0) continue;
    const ranked = rows
      .map((r) => ({ ...r, points: points.get(r.stable_horse_id) ?? 0, season_tokens: tokens.get(r.stable_horse_id) ?? 0 }))
      .sort(byStanding);
    for (const r of ranked.slice(ranked.length - n)) zone.add(r.stable_horse_id);
  }
  return zone;
}

// Per jockey, once per season; the XP horse is the best-placed qualifying horse.
export function leagueGrantsByUser(ctx: RolloverCtx): Map<string, LeagueUserGrants> {
  const out = new Map<string, LeagueUserGrants>();
  if (leagueXpMultiplier(ctx.standings.length) !== 1) return out;

  const { result, previous } = ctx;
  const champions = new Set(result.division_champions.map((c) => c.stable_horse_id));
  const ultimate = new Set(result.division_champions.filter((c) => c.division === 1).map((c) => c.stable_horse_id));
  const promoted = new Set(result.promoted);
  const relegated = new Set(result.relegated);
  const prevPromoted = new Set(previous?.promoted ?? []);
  const escaped = zoneBeforeFinal(ctx);

  const placement = new Map<string, number>();
  for (const [division, rows] of byDivision(ctx.standings)) {
    rows.sort(byStanding).forEach((r, i) => placement.set(r.stable_horse_id, division * 1000 + i));
  }

  const seen = new Map<string, Map<string, Set<AchievementId>>>();
  for (const s of ctx.standings) {
    const id = s.stable_horse_id;
    const earned = new Set<AchievementId>();
    if (champions.has(id)) earned.add('division-champion');
    if (ultimate.has(id)) earned.add('ultimate-champion');
    if (promoted.has(id)) earned.add('promoted');
    if (reachesTopFlight(ctx, s, promoted, relegated)) earned.add('top-flight');
    if (prevPromoted.has(id) && relegated.has(id)) earned.add('yo-yo');
    if (escaped.has(id) && !relegated.has(id)) earned.add('great-escape');
    if (earned.size === 0) continue;
    const perUser = seen.get(s.user_id) ?? new Map<string, Set<AchievementId>>();
    perUser.set(id, earned);
    seen.set(s.user_id, perUser);
  }

  for (const [user_id, horses] of seen) {
    const best = [...horses.keys()].sort((a, b) => placement.get(a)! - placement.get(b)!)[0]!;
    const grants: Partial<Record<AchievementId, number>> = {};
    for (const earned of horses.values()) for (const g of earned) grants[g] = 1;
    out.set(user_id, { stable_horse_id: best, grants });
  }
  return out;
}

// Null when the season has no stored result yet.
export async function loadRolloverCtx(league: League, season: number): Promise<RolloverCtx | null> {
  const org_id = league.org_id;
  const result = await getSeasonResult(org_id, season);
  if (!result) return null;
  const previous = season > 1 ? await getSeasonResult(org_id, season - 1) : null;
  const standings = await listSeasonStandings(org_id, season);
  const races = (await listRacesByOrgId(org_id))
    .filter((r) => r.league_id === org_id && r.league_season === season)
    .sort((a, b) => (a.league_round ?? 0) - (b.league_round ?? 0));
  const fixtures: FinishedHorse[][] = [];
  for (const race of races) {
    const horses = (await listHorses(race.race_id)).map((h) => ({ ...h, final_scored_tokens: h.final_scored_tokens ?? 0 }));
    horses.sort((a, b) => b.final_scored_tokens - a.final_scored_tokens);
    fixtures.push(horses.map((h, i) => ({ ...h, rank: i + 1 })));
  }
  return { league, result, previous, standings, fixtures };
}

// Marks each user before granting (never double-grant); a failed grant unmarks so a re-run retries it.
// `rebuild` skips the markers for backfills that recreate a user's achievements from scratch.
export async function recordLeagueAchievements(
  ctx: RolloverCtx,
  opts: { pay_xp: boolean; rebuild?: boolean; onError?: (user_id: string, error: unknown) => void },
): Promise<void> {
  const { org_id, season, finished_at } = ctx.result;
  for (const [user_id, { stable_horse_id, grants }] of leagueGrantsByUser(ctx)) {
    let marked = false;
    try {
      if (!opts.rebuild) {
        if (!(await tryMarkUserAchievementsRecorded(org_id, season, user_id))) continue;
        marked = true;
      }
      await applyGrants({ user_id, stable_horse_id, grants, at: finished_at, pay_xp: opts.pay_xp });
    } catch (e) {
      if (marked) await unmarkUserAchievementsRecorded(org_id, season, user_id).catch(() => {});
      console.error('recordLeagueAchievements failed for user', { org_id, season, user_id, error: e });
      opts.onError?.(user_id, e);
    }
  }
}
