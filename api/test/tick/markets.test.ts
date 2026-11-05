import { describe, it, expect, vi, afterEach } from 'vitest';
import { randomUUID } from 'node:crypto';
import { priceLiveMarkets } from '../../src/tick/markets.js';
import { getSnapshot, listHistory } from '../../src/db/markets.js';
import * as horsesDb from '../../src/db/horses.js';
import { setRaceEnded } from '../../src/db/races.js';
import { seedLiveRace as seedAnyRace } from '../helpers/races.js';

const MIN = 60_000;
const bucketOf = (ms: number) => Math.floor(ms / MIN);
// Markets belong to orgs, so every priced race here has one.
const seedLiveRace = (opts: Parameters<typeof seedAnyRace>[0]) => seedAnyRace({ orgId: `org-${randomUUID()}`, ...opts });

afterEach(() => { vi.restoreAllMocks(); });

describe('priceLiveMarkets', () => {
  it('prices a live race whose market is open', async () => {
    const { race } = await seedLiveRace({ runners: 2, elapsedMin: 30 });
    const now = new Date();
    await priceLiveMarkets(now);
    const snap = await getSnapshot(race.race_id);
    expect(snap?.bucket).toBe(bucketOf(now.getTime()));
  });

  it('skips a race whose market has not opened', async () => {
    const { race } = await seedLiveRace({ runners: 2, elapsedMin: 5 });
    await priceLiveMarkets(new Date());
    expect(await getSnapshot(race.race_id)).toBeNull();
  });

  it('writes history only on 5-minute buckets', async () => {
    const { race } = await seedLiveRace({ runners: 2, elapsedMin: 30 });
    const onFive = (bucketOf(Date.now()) - (bucketOf(Date.now()) % 5) + 5) * MIN;
    await priceLiveMarkets(new Date(onFive + MIN));
    expect(await listHistory(race.race_id)).toHaveLength(0);
    await priceLiveMarkets(new Date(onFive));
    const rows = await listHistory(race.race_id);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.bucket % 5).toBe(0);
  });

  it('writes a final history row at the finish', async () => {
    const { race } = await seedLiveRace({ runners: 2, elapsedMin: 61, durationHours: 1 });
    const endBucket = bucketOf(Date.parse(race.end_time));
    const now = new Date();
    await priceLiveMarkets(now);
    let rows = await listHistory(race.race_id);
    expect(rows.map((r) => r.bucket)).toEqual([endBucket]);
    expect(rows[0]!.computed_at).toBe(new Date(endBucket * MIN).toISOString());
    await priceLiveMarkets(new Date(now.getTime() + MIN));
    rows = await listHistory(race.race_id);
    expect(rows).toHaveLength(1);
  });

  it('writes the final row when an admin ends a race early, and stops live pricing', async () => {
    const { race } = await seedLiveRace({ runners: 2, elapsedMin: 60 });
    const endedMs = (bucketOf(Date.now()) - 3) * MIN;
    await setRaceEnded(race.race_id, new Date(endedMs).toISOString());
    await priceLiveMarkets(new Date());
    const rows = await listHistory(race.race_id);
    expect(rows.map((r) => r.bucket)).toEqual([bucketOf(endedMs)]);
    expect((await getSnapshot(race.race_id))?.bucket).toBe(bucketOf(endedMs));
  });

  it('skips a race with no org', async () => {
    const { race } = await seedAnyRace({ runners: 2, elapsedMin: 30 });
    await priceLiveMarkets(new Date());
    expect(await getSnapshot(race.race_id)).toBeNull();
  });

  it('one race failing does not stop the next', async () => {
    const bad = await seedLiveRace({ runners: 2, elapsedMin: 30 });
    const good = await seedLiveRace({ runners: 2, elapsedMin: 30 });
    const real = horsesDb.listHorses;
    vi.spyOn(horsesDb, 'listHorses').mockImplementation(async (race_id: string) => {
      if (race_id === bad.race.race_id) throw new Error('bad horse data');
      return real(race_id);
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await priceLiveMarkets(new Date());
    expect(await getSnapshot(bad.race.race_id)).toBeNull();
    expect(await getSnapshot(good.race.race_id)).not.toBeNull();
  });
});
