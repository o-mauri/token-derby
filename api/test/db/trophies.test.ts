import { describe, it, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { Trophy } from '@token-derby/shared';
import { putTrophyIfAbsent, listTrophies } from '../../src/db/trophies.js';
import { updateAchStats } from '../../src/db/achievements.js';

const t = (over: Partial<Trophy>): Trophy => ({
  kind: 'race', division: null, division_name: 'Overall', org_id: 'o', org_name: 'O', season: 1,
  round: 1, race_id: 'r1', stable_horse_id: 's', horse_name: 'H', at: '2026-12-01T00:00:00.000Z', ...over,
});

describe('trophies db', () => {
  it('put is idempotent per key', async () => {
    const u = `u-${randomUUID()}`;
    expect(await putTrophyIfAbsent(u, t({}))).toBe(true);
    expect(await putTrophyIfAbsent(u, t({ horse_name: 'Other' }))).toBe(false);
    expect((await listTrophies(u))[0]!.horse_name).toBe('H');
  });

  it('race, division and season rows for one race do not collide', async () => {
    const u = `u-${randomUUID()}`;
    await putTrophyIfAbsent(u, t({}));
    await putTrophyIfAbsent(u, t({ kind: 'division', division: 1, division_name: 'P' }));
    await putTrophyIfAbsent(u, t({ kind: 'season', division: 1, division_name: 'P', round: undefined, race_id: undefined }));
    expect(await listTrophies(u)).toHaveLength(3);
  });

  it('lists newest first and ignores other rows', async () => {
    const u = `u-${randomUUID()}`;
    await updateAchStats(u, (s) => ({ ...s, races: 1 }));
    await putTrophyIfAbsent(u, t({ race_id: 'a', at: '2026-12-01T00:00:00.000Z' }));
    await putTrophyIfAbsent(u, t({ race_id: 'b', at: '2026-12-03T00:00:00.000Z' }));
    await putTrophyIfAbsent(u, t({ race_id: 'c', at: '2026-12-02T00:00:00.000Z' }));
    expect((await listTrophies(u)).map(x => x.race_id)).toEqual(['b', 'c', 'a']);
  });

  it('returns nothing for a jockey with no trophies', async () => {
    expect(await listTrophies(`u-${randomUUID()}`)).toEqual([]);
  });
});
