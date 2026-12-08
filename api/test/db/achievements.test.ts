import { describe, it, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import {
  getAchStats, updateAchStats, grantAchievement, listAchievementGrants, deleteAllAchievements,
} from '../../src/db/achievements.js';
import { setHorseAchievementsApplied } from '../../src/db/horses.js';

describe('achievement grants', () => {
  it('one-off grant lands once', async () => {
    const u = `u-${randomUUID()}`;
    expect(await grantAchievement(u, 'races-1', 1, '2026-11-01T00:00:00.000Z')).toBe('first');
    expect(await grantAchievement(u, 'races-1', 1, '2026-11-02T00:00:00.000Z')).toBe(false);
    const grants = await listAchievementGrants(u);
    expect(grants).toEqual([{ id: 'races-1', count: 1, first_at: '2026-11-01T00:00:00.000Z', last_at: '2026-11-01T00:00:00.000Z' }]);
  });

  it('repeatable grant accumulates count and keeps first_at', async () => {
    const u = `u-${randomUUID()}`;
    expect(await grantAchievement(u, 'racer', 2, '2026-11-01T00:00:00.000Z', 'r1')).toBe('first');
    expect(await grantAchievement(u, 'racer', 3, '2026-11-05T00:00:00.000Z', 'r2')).toBe('again');
    const [g] = await listAchievementGrants(u);
    expect(g).toMatchObject({ id: 'racer', count: 5, first_at: '2026-11-01T00:00:00.000Z', last_at: '2026-11-05T00:00:00.000Z' });
  });

  it('listAchievementGrants returns only ACH# rows', async () => {
    const u = `u-${randomUUID()}`;
    await updateAchStats(u, (s) => ({ ...s, races: 1 }));
    await grantAchievement(u, 'races-1', 1, '2026-11-01T00:00:00.000Z');
    const grants = await listAchievementGrants(u);
    expect(grants.map((g) => g.id)).toEqual(['races-1']);
  });

  it('deleteAllAchievements clears grants but not stats', async () => {
    const u = `u-${randomUUID()}`;
    await updateAchStats(u, (s) => ({ ...s, races: 1 }));
    await grantAchievement(u, 'races-1', 1, '2026-11-01T00:00:00.000Z');
    await deleteAllAchievements(u);
    expect(await listAchievementGrants(u)).toEqual([]);
    expect((await getAchStats(u)).races).toBe(1);
  });
});

describe('achievement stats', () => {
  it('returns zeroed default when absent', async () => {
    const s = await getAchStats(`u-${randomUUID()}`);
    expect(s).toMatchObject({ races: 0, wins: 0, nemesis_user_id: null, version: 0 });
  });

  it('concurrent stats updates both land', async () => {
    const u = `u-${randomUUID()}`;
    await Promise.all([
      updateAchStats(u, (s) => ({ ...s, races: s.races + 1 })),
      updateAchStats(u, (s) => ({ ...s, races: s.races + 1 })),
    ]);
    const s = await getAchStats(u);
    expect(s.races).toBe(2);
    expect(s.version).toBe(2);
  });
});

describe('setHorseAchievementsApplied', () => {
  it('true then false', async () => {
    const race = `race-${randomUUID()}`;
    const horse = `h-${randomUUID()}`;
    expect(await setHorseAchievementsApplied(race, horse)).toBe(true);
    expect(await setHorseAchievementsApplied(race, horse)).toBe(false);
  });
});
