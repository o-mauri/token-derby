import { describe, it, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import { applyGrants } from '../../src/achievements/apply.js';
import { listAchievementGrants } from '../../src/db/achievements.js';
import { getStableHorse } from '../../src/db/stable.js';
import { putHorseForTest } from '../helpers/horse-seed.js';

const AT = '2026-11-01T00:00:00.000Z';

async function seedHorse(): Promise<{ user_id: string; stable_horse_id: string }> {
  const user_id = `u-${randomUUID()}`;
  const stable_horse_id = `h-${randomUUID()}`;
  await putHorseForTest(user_id, stable_horse_id);
  return { user_id, stable_horse_id };
}

describe('applyGrants', () => {
  it('pays a repeatable\'s xp once, the first time it is earned', async () => {
    const { user_id, stable_horse_id } = await seedHorse();
    const landed = await applyGrants({
      user_id, stable_horse_id, grants: { bridesmaid: 3 }, at: AT, pay_xp: true,
    });
    expect(landed).toEqual(['bridesmaid']);
    expect((await getStableHorse(user_id, stable_horse_id))?.xp).toBe(10);
    expect(await applyGrants({ user_id, stable_horse_id, grants: { bridesmaid: 1 }, at: AT, pay_xp: true })).toEqual(['bridesmaid']);
    expect((await listAchievementGrants(user_id))[0]?.count).toBe(4);
    expect((await getStableHorse(user_id, stable_horse_id))?.xp).toBe(10);
  });

  it('pays nothing when pay_xp is false', async () => {
    const { user_id, stable_horse_id } = await seedHorse();
    const landed = await applyGrants({
      user_id, stable_horse_id, grants: { bridesmaid: 2 }, at: AT, pay_xp: false,
    });
    expect(landed).toEqual(['bridesmaid']);
    expect((await listAchievementGrants(user_id)).map((g) => g.id)).toEqual(['bridesmaid']);
    expect((await getStableHorse(user_id, stable_horse_id))?.xp).toBe(0);
  });

  it('one-off already held pays nothing', async () => {
    const { user_id, stable_horse_id } = await seedHorse();
    const first = await applyGrants({
      user_id, stable_horse_id, grants: { 'rare-find': 1 }, at: AT, pay_xp: true,
    });
    expect(first).toEqual(['rare-find']);
    const again = await applyGrants({
      user_id, stable_horse_id, grants: { 'rare-find': 1 }, at: AT, pay_xp: true,
    });
    expect(again).toEqual([]);
    expect((await getStableHorse(user_id, stable_horse_id))?.xp).toBe(25);
  });

  it('paid_in_race ids record but pay nothing', async () => {
    const { user_id, stable_horse_id } = await seedHorse();
    const landed = await applyGrants({
      user_id, stable_horse_id, grants: { stampede: 2, marathon: 1 }, at: AT, pay_xp: true,
    });
    expect(landed.sort()).toEqual(['marathon', 'stampede']);
    expect((await listAchievementGrants(user_id)).map((g) => g.id).sort()).toEqual(['marathon', 'stampede']);
    expect((await getStableHorse(user_id, stable_horse_id))?.xp).toBe(0);
  });

  it('skips zero grants and pays nothing without a horse', async () => {
    const user_id = `u-${randomUUID()}`;
    const landed = await applyGrants({
      user_id, stable_horse_id: null, grants: { bridesmaid: 0, 'wooden-spoon': 4 }, at: AT, pay_xp: true,
    });
    expect(landed).toEqual(['wooden-spoon']);
    expect((await listAchievementGrants(user_id)).map((g) => g.id)).toEqual(['wooden-spoon']);
  });
});
