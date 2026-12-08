import type { LeagueSeasonResult, LeagueStanding, Race } from '@token-derby/shared';
import { putTrophyIfAbsent } from '../db/trophies.js';
import type { LeagueRaceResult } from '../lib/score-league-race.js';
import { raceTrophies, seasonTrophies, type TrophyGrant } from './grants.js';

async function put(grants: TrophyGrant[]): Promise<void> {
  for (const g of grants) await putTrophyIfAbsent(g.user_id, g.trophy);
}

export async function recordRaceTrophies(args: {
  race: Race;
  org_name: string;
  ranked: { user_id?: string; stable_horse_id?: string; name: string }[];
  result: LeagueRaceResult;
  division_names: string[];
  ended_at: string;
}): Promise<void> {
  await put(raceTrophies({ ...args, divisions: args.result.divisions }));
}

export async function recordSeasonTrophies(args: {
  org_id: string;
  org_name: string;
  result: Pick<LeagueSeasonResult, 'season' | 'division_champions' | 'finished_at'>;
  standings: Pick<LeagueStanding, 'stable_horse_id' | 'user_id'>[];
}): Promise<void> {
  await put(seasonTrophies(args));
}
