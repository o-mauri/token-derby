import type { LeagueSeasonResult, LeagueStanding, Race, Trophy } from '@token-derby/shared';
import type { LeagueRaceResult } from '../lib/score-league-race.js';

export type TrophyGrant = { user_id: string; trophy: Trophy };

type RankedHorse = { user_id?: string; stable_horse_id?: string; name: string };

// Overall winner gets `race`; each division's first place gets `division`. Pure.
export function raceTrophies(args: {
  race: Pick<Race, 'race_id' | 'league_id' | 'league_season' | 'league_round'>;
  org_name: string;
  ranked: RankedHorse[];
  divisions: LeagueRaceResult['divisions'];
  division_names: string[];
  ended_at: string;
}): TrophyGrant[] {
  const { race, org_name, ranked, divisions, division_names, ended_at } = args;
  if (!race.league_id || race.league_season === undefined || race.league_round === undefined) return [];
  const base = {
    org_id: race.league_id, org_name, season: race.league_season, round: race.league_round,
    race_id: race.race_id, at: ended_at,
  };
  const userOf = new Map<string, RankedHorse>();
  for (const h of ranked) if (h.stable_horse_id) userOf.set(h.stable_horse_id, h);
  const out: TrophyGrant[] = [];

  const winner = ranked[0];
  if (winner?.user_id && winner.stable_horse_id) {
    out.push({
      user_id: winner.user_id,
      trophy: {
        ...base, kind: 'race', division: null, division_name: 'Overall',
        stable_horse_id: winner.stable_horse_id, horse_name: winner.name,
      },
    });
  }
  for (const d of divisions) {
    const first = d.order.find(o => o.position === 1) ?? d.order[0];
    const horse = first ? userOf.get(first.stable_horse_id) : undefined;
    if (!first || !horse?.user_id) continue;
    out.push({
      user_id: horse.user_id,
      trophy: {
        ...base, kind: 'division', division: d.division,
        division_name: division_names[d.division - 1] ?? `Division ${d.division}`,
        stable_horse_id: first.stable_horse_id, horse_name: first.horse_name,
      },
    });
  }
  return out;
}

// One `season` trophy per division champion, owner resolved from the standings rows. Pure.
export function seasonTrophies(args: {
  org_id: string;
  org_name: string;
  result: Pick<LeagueSeasonResult, 'season' | 'division_champions' | 'finished_at'>;
  standings: Pick<LeagueStanding, 'stable_horse_id' | 'user_id'>[];
}): TrophyGrant[] {
  const { org_id, org_name, result, standings } = args;
  const out: TrophyGrant[] = [];
  for (const c of result.division_champions) {
    const row = standings.find(s => s.stable_horse_id === c.stable_horse_id);
    if (!row?.user_id) continue;
    out.push({
      user_id: row.user_id,
      trophy: {
        kind: 'season', division: c.division, division_name: c.name, org_id, org_name,
        season: result.season, stable_horse_id: c.stable_horse_id, horse_name: c.horse_name,
        at: result.finished_at,
      },
    });
  }
  return out;
}
