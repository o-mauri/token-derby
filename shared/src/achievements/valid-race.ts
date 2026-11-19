import type { Horse, Race } from '../types.js';
import { raceLiveDurationMs, raceXpMultiplier } from '../levels.js';

// A race counts toward achievements only when it earns full race XP.
export function isAchievementRace(
  race: Race,
  horses: Pick<Horse, 'user_id'>[],
  now: Date,
): boolean {
  if (!race.org_id) return false;
  const distinct_jockeys = new Set(
    horses.map(h => h.user_id).filter((id): id is string => Boolean(id)),
  ).size;
  const duration_ms = raceLiveDurationMs(race, now);
  return raceXpMultiplier({ distinct_jockeys, duration_ms }) === 1;
}
