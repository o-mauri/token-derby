import { isAchievementRace, type AchievementId, type Race } from '@token-derby/shared';
import { updateAchStats, type AchStats } from '../db/achievements.js';
import { setHorseAchievementsApplied } from '../db/horses.js';
import { getLeague } from '../db/leagues.js';
import { getSeasonResult } from '../db/league-results.js';
import { listSeasonStandings } from '../db/league-standings.js';
import type { LeagueRaceResult } from '../lib/score-league-race.js';
import { applyGrants } from './apply.js';
import type { FinishedHorse, LeagueCtx, RaceFinishCtx } from './context.js';
import { nextStats, RACE_CHECKS } from './race-checks.js';

export type RecordOpts = {
  pay_xp: boolean;
  rebuild?: boolean;
  league_divisions?: LeagueRaceResult['divisions'];
  // Called for each horse that failed after logging; live callers leave it unset.
  onError?: (user_id: string | undefined, error: unknown) => void;
  // Limits which ids are granted; stats are always updated. Defaults to all.
  grantFilter?: (id: AchievementId) => boolean;
};

type LeagueBase = Pick<LeagueCtx, 'final_round' | 'reigning_ultimate_user_ids'>;

async function loadLeagueBase(race: Race): Promise<LeagueBase | undefined> {
  if (!race.league_id) return undefined;
  const league = await getLeague(race.league_id);
  if (!league) return undefined;
  let reigning: string[] = [];
  const prev = (race.league_season ?? 0) - 1;
  if (prev >= 1) {
    const result = await getSeasonResult(race.league_id, prev);
    const top = result?.division_champions.find(d => d.division === 1);
    if (top) {
      const rows = await listSeasonStandings(race.league_id, prev);
      const row = rows.find(r => r.stable_horse_id === top.stable_horse_id);
      if (row?.user_id) reigning = [row.user_id];
    }
  }
  return {
    final_round: race.league_round === league.races_per_season,
    reigning_ultimate_user_ids: reigning,
  };
}

function divisionOf(
  divisions: LeagueRaceResult['divisions'] | undefined,
  stable_horse_id: string | undefined,
): Pick<LeagueCtx, 'my_division' | 'division_rank'> {
  for (const d of divisions ?? []) {
    const hit = d.order.find(o => o.stable_horse_id === stable_horse_id);
    if (hit) return { my_division: d.division, division_rank: hit.position };
  }
  return { my_division: null, division_rank: null };
}

// Records stats and grants for each eligible horse; the per-horse gate makes reruns no-ops.
export async function recordRaceAchievements(
  race: Race,
  ranked: FinishedHorse[],
  now: Date,
  opts: RecordOpts,
): Promise<void> {
  if (!isAchievementRace(race, ranked, now)) return;
  const finished_at = now.toISOString();
  const leagueBase = await loadLeagueBase(race);

  async function recordHorse(me: FinishedHorse): Promise<void> {
    if (!me.user_id || !me.stable_horse_id) return;
    if (!opts.rebuild && !(await setHorseAchievementsApplied(race.race_id, me.horse_id))) return;

    const league = leagueBase
      ? { ...leagueBase, ...divisionOf(opts.league_divisions, me.stable_horse_id) }
      : undefined;
    let snapshot!: AchStats;
    await updateAchStats(me.user_id, stats => {
      snapshot = stats;
      return nextStats({ race, field: ranked, me, stats, finished_at, league });
    });
    const ctx: RaceFinishCtx = { race, field: ranked, me, stats: snapshot, finished_at, league };
    const keep = opts.grantFilter ?? (() => true);
    const grants = Object.fromEntries(
      Object.entries(RACE_CHECKS)
        .filter(([id]) => keep(id as AchievementId))
        .map(([id, check]) => [id, check(ctx)]),
    );
    await applyGrants({
      user_id: me.user_id,
      stable_horse_id: me.stable_horse_id,
      grants,
      at: finished_at,
      race_id: race.race_id,
      pay_xp: opts.pay_xp,
    });
  }

  for (const me of ranked) {
    try {
      await recordHorse(me);
    } catch (e) {
      console.error('recordRaceAchievements failed for horse', { race_id: race.race_id, horse_id: me.horse_id, error: e });
      opts.onError?.(me.user_id, e);
    }
  }
}
