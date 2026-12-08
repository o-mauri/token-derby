import type { Horse, Race } from '@token-derby/shared';
import type { AchStats } from '../db/achievements.js';

export type FinishedHorse = Horse & { rank: number; final_scored_tokens: number };

export type LeagueCtx = {
  final_round: boolean;
  reigning_ultimate_user_ids: string[];
  my_division: number | null;
  division_rank: number | null;
};

export type RaceFinishCtx = {
  race: Race;
  field: FinishedHorse[];
  me: FinishedHorse;
  stats: AchStats;
  finished_at: string;
  league?: LeagueCtx;
};

// Returns how many times this event is granted (0 = none).
export type Check<C> = (ctx: C) => number;
