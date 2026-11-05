import { MARKET_OPEN_MIN, type Race } from '@token-derby/shared';
import { listRacesEndingAfter } from '../db/races.js';
import { listHorses } from '../db/horses.js';
import { hasHistoryAt, putSnapshot, appendHistory, HISTORY_RETENTION_MS } from '../db/markets.js';
import { ensureSnapshot, loadRoster, priceRaceNow, EMPTY_ROSTER } from '../lib/price-race.js';
import { stampDivisions } from '../lib/divisions.js';

const MIN = 60_000;
// How long after the finish the tick still looks for a missing final row.
const FINAL_WINDOW_MS = 10 * MIN;
// end_time is compared as a string by the index; an API caller may send a UTC
// offset, so look back the widest offset and decide with Date.parse below.
const MAX_UTC_OFFSET_MS = 14 * 60 * MIN;

// An admin can end a race early; it finishes at whichever comes first.
function finishMs(race: Race): number {
  const end = Date.parse(race.end_time);
  const ended = race.ended_at ? Date.parse(race.ended_at) : NaN;
  return Number.isFinite(ended) ? Math.min(end, ended) : end;
}

async function priceLive(race: Race, nowMs: number): Promise<void> {
  const horses = await listHorses(race.race_id);
  await stampDivisions(race, horses);
  await ensureSnapshot(race, horses, nowMs);
}

// One last history row at the finish bucket, priced with no time left to run.
async function priceFinal(race: Race, atMs: number): Promise<void> {
  const bucket = Math.floor(atMs / MIN);
  if (await hasHistoryAt(race.race_id, bucket)) return;
  const finished = { ...race, end_time: new Date(atMs).toISOString() };
  const horses = await listHorses(race.race_id);
  await stampDivisions(race, horses);
  let roster = EMPTY_ROSTER;
  try {
    roster = await loadRoster(finished, horses, atMs);
  } catch (error) {
    console.error('roster load failed', { race_id: race.race_id, error });
  }
  const snap = priceRaceNow(finished, horses, atMs, roster);
  await putSnapshot(snap);
  await appendHistory(snap, HISTORY_RETENTION_MS);
}

// Prices every race whose market is open, then writes the final row for races
// that finished in the last few minutes. Each race fails on its own.
export async function priceLiveMarkets(now: Date): Promise<void> {
  const nowMs = now.getTime();
  const races = await listRacesEndingAfter(new Date(nowMs - FINAL_WINDOW_MS - MAX_UTC_OFFSET_MS).toISOString());
  for (const race of races) {
    // Markets are per org; an org-less race has no market to price.
    if (!race.org_id) continue;
    try {
      const opensMs = Date.parse(race.start_time) + MARKET_OPEN_MIN * MIN;
      const endMs = finishMs(race);
      if (nowMs < opensMs || endMs < opensMs) continue;
      if (nowMs < endMs) await priceLive(race, nowMs);
      else if (nowMs - endMs <= FINAL_WINDOW_MS) await priceFinal(race, endMs);
    } catch (e) {
      console.error('market pricing failed', { race_id: race.race_id, error: e instanceof Error ? e.message : String(e) });
    }
  }
}
