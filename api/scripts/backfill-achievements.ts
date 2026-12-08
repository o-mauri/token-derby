// One-off: rebuild every jockey's achievements from stored race history, league seasons and
// current hats. In-race ones are skipped. Never pays XP. Dry run unless --apply.
// AWS_PROFILE=personal AWS_REGION=eu-west-2 npx tsx api/scripts/backfill-achievements.ts [--apply]
import { pathToFileURL } from 'node:url';
import { ScanCommand } from '@aws-sdk/lib-dynamodb';
import { achievementById, isAchievementRace, scoredOf, type AchievementId, type Horse, type Race } from '@token-derby/shared';
import { ddb, TABLE } from '../src/db/client.js';
import {
  ACHIEVEMENT_SK_PREFIX, ACHIEVEMENT_STATS_SK, HORSE_SK_PREFIX, RACE_PK_PREFIX,
  STABLE_HORSE_SK_PREFIX, USER_PK_PREFIX,
} from '../src/db/keys.js';
import { deleteAllAchievements, listAchievementGrants, resetAchStats } from '../src/db/achievements.js';
import { recordRaceAchievements } from '../src/achievements/on-race-finish.js';
import { recordHatAchievements } from '../src/achievements/hat-checks.js';
import { leagueGrantsByUser, loadRolloverCtx, recordLeagueAchievements, type RolloverCtx } from '../src/achievements/league-checks.js';
import type { FinishedHorse } from '../src/achievements/context.js';
import { getLeague } from '../src/db/leagues.js';
import { listSeasonStandingRounds } from '../src/db/league-standings.js';
import { rankLeagueDivisions, type FinishedHorse as LeagueHorse, type LeagueRaceResult } from '../src/lib/score-league-race.js';

type Row = Record<string, any>;

// One user whose achievements failed to rebuild for a race or their hats.
export type BackfillFailure = { source: string; user_id: string | undefined; error: string };
export type BackfillResult = { users: number; grants: number; failures: BackfillFailure[] };

export type BackfillOpts = {
  apply: boolean;
  // Tests only: limits races to these orgs and skips the global user sweep,
  // but still wipes every found user's achievements from all orgs.
  org_ids?: string[];
};

// In-race achievements need live heartbeat history, so they start at launch.
const backfillable = (id: AchievementId) => {
  const a = achievementById(id);
  return a.backfill && a.section !== 'in-race';
};

type StandingRounds = Awaited<ReturnType<typeof listSeasonStandingRounds>>;

// A league race's per-division finishing order, from the standing rows that scored its round.
function raceDivisions(race: Race, ranked: (FinishedHorse & { final_tokens: number })[], standings: StandingRounds): LeagueRaceResult['divisions'] {
  const divOf = new Map<string, number>();
  for (const s of standings) if (s.scored_rounds.includes(race.league_round!)) divOf.set(s.stable_horse_id, s.division);
  return rankLeagueDivisions(ranked.flatMap((h) => {
    const division = h.stable_horse_id ? divOf.get(h.stable_horse_id) : undefined;
    return division === undefined ? [] : [{ h: h as LeagueHorse & { stable_horse_id: string }, division }];
  }));
}

async function scanAll(): Promise<Row[]> {
  const out: Row[] = [];
  let ExclusiveStartKey: Row | undefined;
  do {
    const res: any = await ddb.send(new ScanCommand({ TableName: TABLE, ExclusiveStartKey }));
    out.push(...(res.Items ?? []));
    ExclusiveStartKey = res.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return out;
}

// Same order as finaliseRace: scored distance desc, earlier join wins ties.
function rankStored(horses: Horse[]): (FinishedHorse & { final_tokens: number })[] {
  return horses
    .map((h) => ({ ...h, final_tokens: h.final_tokens ?? h.current_tokens, final_scored_tokens: h.final_scored_tokens ?? scoredOf(h) }))
    .sort((a, b) => b.final_scored_tokens - a.final_scored_tokens
      || new Date(a.joined_at).getTime() - new Date(b.joined_at).getTime())
    .map((h, i) => ({ ...h, rank: i + 1 }));
}

export async function backfillAchievements(opts: BackfillOpts): Promise<BackfillResult> {
  const orgs = opts.org_ids ? new Set(opts.org_ids) : null;
  const items = await scanAll();
  const meta = new Map<string, Race>();
  const horsesByRace = new Map<string, Horse[]>();
  const users = new Set<string>();
  for (const it of items) {
    const pk = String(it.pk ?? ''), sk = String(it.sk ?? '');
    if (pk.startsWith(RACE_PK_PREFIX)) {
      const rid = pk.slice(RACE_PK_PREFIX.length);
      if (sk === 'META') meta.set(rid, it as Race);
      else if (sk.startsWith(HORSE_SK_PREFIX)) horsesByRace.set(rid, [...(horsesByRace.get(rid) ?? []), it as Horse]);
    } else if (!orgs && pk.startsWith(USER_PK_PREFIX)) {
      const uid = pk.slice(USER_PK_PREFIX.length);
      const hasHats = sk.startsWith(STABLE_HORSE_SK_PREFIX) && Array.isArray(it.hats) && it.hats.length > 0;
      if (sk.startsWith(ACHIEVEMENT_SK_PREFIX) || sk === ACHIEVEMENT_STATS_SK || hasHats) users.add(uid);
    }
  }

  const races: { race: Race; ranked: (FinishedHorse & { final_tokens: number })[]; at: Date }[] = [];
  for (const [rid, race] of meta) {
    if (!race.ended_at || (orgs && !orgs.has(race.org_id ?? ''))) continue;
    const at = new Date(race.ended_at);
    const horses = horsesByRace.get(rid) ?? [];
    if (!Number.isFinite(at.getTime()) || !isAchievementRace(race, horses, at)) continue;
    races.push({ race, ranked: rankStored(horses), at });
    for (const h of horses) if (h.user_id && h.stable_horse_id) users.add(h.user_id);
  }
  races.sort((a, b) => a.at.getTime() - b.at.getTime());

  // Finished league seasons, oldest first, and each league race's division order.
  const seasons: RolloverCtx[] = [];
  const standingsBySeason = new Map<string, StandingRounds>();
  const leagueIds = new Set(races.flatMap(({ race }) => (race.league_id ? [race.league_id] : [])));
  for (const org_id of leagueIds) {
    const league = await getLeague(org_id);
    if (!league) continue;
    for (let season = 1; season < league.current_season; season++) {
      const ctx = await loadRolloverCtx(league, season);
      if (!ctx) continue;
      seasons.push(ctx);
      for (const uid of leagueGrantsByUser(ctx).keys()) users.add(uid);
    }
  }
  seasons.sort((a, b) => a.result.finished_at.localeCompare(b.result.finished_at));
  const divisionsFor = async (race: Race, ranked: (FinishedHorse & { final_tokens: number })[]) => {
    if (!race.league_id || race.league_season === undefined || race.league_round === undefined) return undefined;
    const key = `${race.league_id}#${race.league_season}`;
    if (!standingsBySeason.has(key)) standingsBySeason.set(key, await listSeasonStandingRounds(race.league_id, race.league_season));
    return raceDivisions(race, ranked, standingsBySeason.get(key)!);
  };

  console.log(`users: ${users.size}  valid races: ${races.length}  finished league seasons: ${seasons.length}`);
  if (!opts.apply) {
    console.log('dry run: nothing written (pass --apply to rebuild)');
    return { users: users.size, grants: 0, failures: [] };
  }

  for (const uid of users) {
    await deleteAllAchievements(uid);
    await resetAchStats(uid);
  }
  const failures: BackfillFailure[] = [];
  const failed = (source: string) => (user_id: string | undefined, e: unknown) =>
    failures.push({ source, user_id, error: e instanceof Error ? e.message : String(e) });
  for (const { race, ranked, at } of races) {
    await recordRaceAchievements(race, ranked, at, {
      pay_xp: false, rebuild: true, grantFilter: backfillable, onError: failed(`race ${race.race_id}`),
      league_divisions: await divisionsFor(race, ranked),
    });
  }
  for (const ctx of seasons) {
    await recordLeagueAchievements(ctx, {
      pay_xp: false, rebuild: true, onError: failed(`league ${ctx.result.org_id} season ${ctx.result.season}`),
    });
  }
  for (const uid of users) {
    await recordHatAchievements(uid, null, { pay_xp: false, grantFilter: backfillable }).catch((e) => failed('hats')(uid, e));
  }

  let grants = 0;
  for (const uid of users) grants += (await listAchievementGrants(uid)).length;
  console.log(`rebuilt ${users.size} users, ${grants} achievement rows`);
  if (failures.length) {
    console.error(`${failures.length} failures:`);
    for (const f of failures) console.error(`  ${f.source}  user ${f.user_id ?? '-'}: ${f.error}`);
  }
  return { users: users.size, grants, failures };
}

async function main(): Promise<void> {
  const { failures } = await backfillAchievements({ apply: process.argv.includes('--apply') });
  if (failures.length) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
