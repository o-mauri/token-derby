import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { Horse, Race } from '@token-derby/shared';
import { putRace } from '../../src/db/races.js';
import { putHorse } from '../../src/db/horses.js';
import { finaliseRace } from '../../src/lib/finalise-race.js';
import { listAchievementGrants, getAchStats } from '../../src/db/achievements.js';
import { getStableHorse } from '../../src/db/stable.js';
import { putHorseForTest } from '../helpers/horse-seed.js';

const NOW = new Date('2026-04-22T17:00:00Z');

let prevFlag: string | undefined;
beforeEach(() => { prevFlag = process.env.ACHIEVEMENTS_LIVE; process.env.ACHIEVEMENTS_LIVE = '1'; });
afterEach(() => {
  if (prevFlag === undefined) delete process.env.ACHIEVEMENTS_LIVE;
  else process.env.ACHIEVEMENTS_LIVE = prevFlag;
});

function makeRace(o: Partial<Race> = {}): Race {
  return {
    race_id: `r-${randomUUID()}`,
    name: 'Ach Test',
    start_time: '2026-04-22T09:00:00Z',
    end_time: '2026-04-22T17:00:00Z',
    tz: 'Europe/London',
    max_participants: 30,
    join_code: `J${randomUUID().slice(0, 5).toUpperCase()}`,
    created_at: '2026-04-22T08:00:00Z',
    org_id: `org-${randomUUID()}`,
    ...o,
  };
}

async function seed(race: Race, tokens: number[]) {
  const users: { user_id: string; stable_horse_id: string }[] = [];
  for (const [i, t] of tokens.entries()) {
    const user_id = `u-${randomUUID()}`;
    const stable_horse_id = `s-${randomUUID()}`;
    await putHorseForTest(user_id, stable_horse_id);
    const h: Horse = {
      horse_id: `h-${randomUUID()}`, stable_horse_id, name: `H${i}`,
      colors: { body: '#fff', mane: '#000', tail: '#000', saddle: '#f00' },
      current_tokens: t, last_heartbeat: NOW.toISOString(),
      joined_at: `2026-04-22T09:0${i}:00Z`, user_id, user_name: `U${i}`, xp: 0,
    };
    await putHorse(race.race_id, h, `tok-${h.horse_id}`);
    users.push({ user_id, stable_horse_id });
  }
  return users;
}

describe('recordRaceAchievements via finaliseRace', () => {
  it('valid race records results and pays XP', async () => {
    const race = makeRace();
    await putRace(race, `admin-${race.race_id}`);
    const [first] = await seed(race, [300, 200, 100]);
    await finaliseRace(race, NOW);
    const ids = (await listAchievementGrants(first!.user_id)).map(g => g.id);
    expect(ids).toContain('races-1');
    expect(ids).toContain('wins-1');
    expect((await getAchStats(first!.user_id)).races).toBe(1);
  });

  it('non-org race records nothing', async () => {
    const race = makeRace({ org_id: undefined });
    await putRace(race, `admin-${race.race_id}`);
    const [first] = await seed(race, [300, 200, 100]);
    await finaliseRace(race, NOW);
    expect(await listAchievementGrants(first!.user_id)).toEqual([]);
    expect((await getAchStats(first!.user_id)).races).toBe(0);
  });

  it('finalise twice grants once', async () => {
    const race = makeRace();
    await putRace(race, `admin-${race.race_id}`);
    const [first] = await seed(race, [300, 200, 100]);
    await finaliseRace(race, NOW);
    const grants = await listAchievementGrants(first!.user_id);
    const xp = (await getStableHorse(first!.user_id, first!.stable_horse_id))?.xp;
    await finaliseRace(race, NOW);
    expect(await listAchievementGrants(first!.user_id)).toEqual(grants);
    expect((await getAchStats(first!.user_id)).races).toBe(1);
    expect((await getStableHorse(first!.user_id, first!.stable_horse_id))?.xp).toBe(xp);
  });

  it('flag off records nothing', async () => {
    delete process.env.ACHIEVEMENTS_LIVE;
    const race = makeRace();
    await putRace(race, `admin-${race.race_id}`);
    const [first] = await seed(race, [300, 200, 100]);
    await finaliseRace(race, NOW);
    expect(await listAchievementGrants(first!.user_id)).toEqual([]);
  });
});
