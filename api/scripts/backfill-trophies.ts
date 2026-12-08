// One-off: grant trophies for every past league race and season. Idempotent (put-if-absent).
// Dry run unless --apply; --dry-run is accepted and forces a dry run.
// AWS_PROFILE=personal AWS_REGION=eu-west-2 npx tsx api/scripts/backfill-trophies.ts --dry-run
import { pathToFileURL } from 'node:url';
import type { Horse, League, LeagueSeasonResult, LeagueStanding, Race } from '@token-derby/shared';
import { listHorses } from '../src/db/horses.js';
import { listAllLeagues } from '../src/db/leagues.js';
import { listSeasonStandingRounds } from '../src/db/league-standings.js';
import { getOrganisationById } from '../src/db/organisations.js';
import { listRacesByOrgId } from '../src/db/races.js';
import { getSeasonResult } from '../src/db/league-results.js';
import { putTrophyIfAbsent } from '../src/db/trophies.js';
import { rankLeagueDivisions, type FinishedHorse } from '../src/lib/score-league-race.js';
import { raceTrophies, seasonTrophies, type TrophyGrant } from '../src/trophies/grants.js';

type StandingRounds = LeagueStanding & { scored_rounds: number[] };

export type BackfillFailure = { source: string; error: string };
export type JockeyCounts = { titles: Record<number, number>; overall: number; division: Record<number, number> };
export type BackfillResult = {
  grants: TrophyGrant[];
  written: number;
  jockeys: Map<string, JockeyCounts>;
  failures: BackfillFailure[];
};
export type BackfillOpts = {
  apply: boolean;
  // Tests only: limits the run to these orgs.
  org_ids?: string[];
};

const ts = (iso: string) => new Date(iso).getTime();

// Same order as finaliseRace: scored distance desc, earlier join wins ties.
function rankField(horses: Horse[]): (FinishedHorse & { name: string })[] {
  return horses
    .map((h) => {
      const final_tokens = h.final_tokens ?? h.current_tokens;
      return { ...h, final_tokens, final_scored_tokens: h.final_scored_tokens ?? final_tokens };
    })
    .sort((a, b) => b.final_scored_tokens - a.final_scored_tokens || ts(a.joined_at) - ts(b.joined_at));
}

// Pure: the trophies one finished league race earned. Divisions come from the standing
// rows that scored this round; horses with no such row are only eligible for `race`.
export function reconstructRaceTrophies(args: {
  race: Race;
  horses: Horse[];
  standings: StandingRounds[];
  org_name: string;
  division_names: string[];
}): TrophyGrant[] {
  const { race, horses, standings, org_name, division_names } = args;
  if (!race.ended_at || race.league_round === undefined) return [];
  const ranked = rankField(horses);
  const divOf = new Map<string, number>();
  for (const s of standings) if (s.scored_rounds.includes(race.league_round)) divOf.set(s.stable_horse_id, s.division);
  const entries = ranked.flatMap((h) => {
    const division = h.stable_horse_id ? divOf.get(h.stable_horse_id) : undefined;
    return division === undefined ? [] : [{ h: h as FinishedHorse & { stable_horse_id: string }, division }];
  });
  return raceTrophies({
    race, org_name, ranked, divisions: rankLeagueDivisions(entries), division_names, ended_at: race.ended_at,
  });
}

// Every trophy owed to one league: its finished races plus its stored season results.
export async function reconstructLeagueTrophies(league: League): Promise<{ grants: TrophyGrant[]; failures: BackfillFailure[] }> {
  const { org_id } = league;
  const grants: TrophyGrant[] = [];
  const failures: BackfillFailure[] = [];
  const org = await getOrganisationById(org_id);
  const races = (await listRacesByOrgId(org_id)).filter((r) => r.league_id === org_id && r.ended_at && r.league_season !== undefined);
  const seasons = new Set<number>(races.map((r) => r.league_season!));
  for (let s = 1; s <= league.current_season; s++) seasons.add(s);
  const configNames = league.divisions.map((d) => d.name);

  for (const season of [...seasons].sort((a, b) => a - b)) {
    try {
      const [standings, result] = await Promise.all([listSeasonStandingRounds(org_id, season), getSeasonResult(org_id, season)]);
      const names = result?.division_names?.length ? result.division_names : configNames;
      const org_name = org?.org_name ?? races.find((r) => r.organisation_name)?.organisation_name ?? '';
      for (const race of races.filter((r) => r.league_season === season)) {
        try {
          const horses = await listHorses(race.race_id);
          grants.push(...reconstructRaceTrophies({ race, horses, standings, org_name, division_names: names }));
        } catch (e) {
          failures.push({ source: `race ${race.race_id}`, error: e instanceof Error ? e.message : String(e) });
        }
      }
      if (result) grants.push(...seasonTrophies({ org_id, org_name, result: result as LeagueSeasonResult, standings }));
    } catch (e) {
      failures.push({ source: `org ${org_id} season ${season}`, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return { grants, failures };
}

export function countByJockey(grants: TrophyGrant[]): Map<string, JockeyCounts> {
  const out = new Map<string, JockeyCounts>();
  for (const { user_id, trophy: t } of grants) {
    const c = out.get(user_id) ?? { titles: {}, overall: 0, division: {} };
    if (t.kind === 'season') c.titles[t.division!] = (c.titles[t.division!] ?? 0) + 1;
    else if (t.kind === 'race') c.overall++;
    else c.division[t.division!] = (c.division[t.division!] ?? 0) + 1;
    out.set(user_id, c);
  }
  return out;
}

const sum = (r: Record<number, number>) => Object.values(r).reduce((a, b) => a + b, 0);
const tiers = (r: Record<number, number>) => Object.entries(r).map(([d, n]) => `d${d}:${n}`).join(' ') || '-';

export async function backfillTrophies(opts: BackfillOpts): Promise<BackfillResult> {
  const only = opts.org_ids ? new Set(opts.org_ids) : null;
  const leagues = (await listAllLeagues()).filter((l) => !only || only.has(l.org_id));
  const grants: TrophyGrant[] = [];
  const failures: BackfillFailure[] = [];
  for (const league of leagues) {
    try {
      const r = await reconstructLeagueTrophies(league);
      grants.push(...r.grants);
      failures.push(...r.failures);
    } catch (e) {
      failures.push({ source: `org ${league.org_id}`, error: e instanceof Error ? e.message : String(e) });
    }
  }

  const jockeys = countByJockey(grants);
  let written = 0;
  if (opts.apply) {
    for (const g of grants) {
      try {
        if (await putTrophyIfAbsent(g.user_id, g.trophy)) written++;
      } catch (e) {
        failures.push({ source: `trophy ${g.trophy.kind} user ${g.user_id}`, error: e instanceof Error ? e.message : String(e) });
      }
    }
  }

  const all = [...jockeys.values()];
  console.log(`leagues: ${leagues.length}  jockeys: ${jockeys.size}`);
  console.log(`season titles: ${all.reduce((n, c) => n + sum(c.titles), 0)}  overall race wins: ${all.reduce((n, c) => n + c.overall, 0)}  division race wins: ${all.reduce((n, c) => n + sum(c.division), 0)}`);
  for (const [uid, c] of jockeys) {
    console.log(`  ${uid}  titles ${sum(c.titles)} (${tiers(c.titles)})  overall ${c.overall}  division ${sum(c.division)} (${tiers(c.division)})`);
  }
  console.log(opts.apply ? `wrote ${written} new of ${grants.length} trophies` : 'dry run: nothing written (pass --apply to grant)');
  if (failures.length) {
    console.error(`${failures.length} failures:`);
    for (const f of failures) console.error(`  ${f.source}: ${f.error}`);
  }
  return { grants, written, jockeys, failures };
}

async function main(): Promise<void> {
  const apply = process.argv.includes('--apply') && !process.argv.includes('--dry-run');
  const { failures } = await backfillTrophies({ apply });
  if (failures.length) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
