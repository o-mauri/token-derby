import { scoredOf, type GetRaceResponse, type MarketSnapshot, type RaceSummary } from '@token-derby/shared';
import type { BoardHorse } from '@token-derby/ui';

const MINUTE_MS = 60_000;
/** How long after a race ends the API keeps writing its final prices. */
export const FINAL_WINDOW_MS = 10 * MINUTE_MS;

type Poll = { value: () => unknown; error: () => unknown };
/** True while a poll has neither a value nor an error. */
export const pollWaiting = (p: Poll) => p.value() === undefined && p.error() === undefined;
/** True when a poll has failed and has nothing to show. */
export const pollFailed = (p: Poll) => p.error() !== undefined && p.value() === undefined;

/** The live race the org pages follow: the most recently started, if two overlap. */
export function currentLive(races: readonly RaceSummary[]): RaceSummary | undefined {
  return races.filter((r) => r.status === 'live').sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time)).at(-1);
}

/** The race to show by default: the live one, else the latest to have finished. */
export function marketRace(races: readonly RaceSummary[]): RaceSummary | null {
  const endedAt = (r: RaceSummary) => Date.parse(r.ended_at ?? r.end_time);
  return currentLive(races) ?? races.filter((r) => r.status === 'finished').sort((a, b) => endedAt(b) - endedAt(a))[0] ?? null;
}

/** A race's joined horses as market runners, scored on scored tokens like the prices beside them. */
export function boardHorses(race: GetRaceResponse | null): BoardHorse[] {
  return (race?.horses ?? []).map((h): BoardHorse => ({
    horse_id: h.horse_id, name: h.name, colors: h.colors, division: h.division, jockey: h.user_name, banked: scoredOf(h), rank: h.rank, joined: true,
  }));
}

/** The newer of the last live snapshot and the last history row, by bucket; either may be missing. */
export function latestSnapshot(live: MarketSnapshot | null | undefined, history: readonly MarketSnapshot[] | null | undefined): MarketSnapshot | null {
  const last = history?.at(-1) ?? null;
  if (!live) return last;
  return last && last.bucket >= live.bucket ? last : live;
}

/** True once a finished race's history holds its final row (stamped in the finish's minute, as the API does: the earlier of end and ended_at), or the API's final window has passed. */
export function historyComplete(history: readonly MarketSnapshot[], race: { end_time: string; ended_at?: string }, nowMs: number): boolean {
  const end = Date.parse(race.end_time);
  const finishMs = race.ended_at ? Math.min(end, Date.parse(race.ended_at)) : end;
  return history.some((s) => s.bucket >= Math.floor(finishMs / MINUTE_MS)) || nowMs - finishMs > FINAL_WINDOW_MS;
}
