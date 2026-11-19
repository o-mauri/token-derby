import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { Horse, Race } from '@token-derby/shared';
import { putRace } from '../../src/db/races.js';
import { putHorse } from '../../src/db/horses.js';
import { finaliseRace } from '../../src/lib/finalise-race.js';
import { listAchievementGrants, getAchStats } from '../../src/db/achievements.js';
import { getStableHorse } from '../../src/db/stable.js';
import { recordRaceAchievements } from '../../src/achievements/on-race-finish.js';
import { putLeague } from '../../src/db/leagues.js';
import { putSeasonResultIfAbsent } from '../../src/db/league-results.js';
import { ensureStanding } from '../../src/db/league-standings.js';
import { setHorseAchievementsApplied, listHorses } from '../../src/db/horses.js';
import type { FinishedHorse } from '../../src/achievements/context.js';
import type { League } from '@token-derby/shared';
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
    // races-1 (10) + wins-1 (25)
    expect((await getStableHorse(first!.user_id, first!.stable_horse_id))?.xp).toBeGreaterThanOrEqual(35);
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

async function rankedOf(race: Race): Promise<FinishedHorse[]> {
  const hs = await listHorses(race.race_id);
  return hs
    .sort((a, b) => b.current_tokens - a.current_tokens)
    .map((h, i) => ({ ...h, rank: i + 1, final_scored_tokens: h.current_tokens }));
}

describe('recordRaceAchievements direct', () => {
  it('rebuild records again despite the gate; pay_xp false leaves XP alone', async () => {
    const race = makeRace();
    await putRace(race, `admin-${race.race_id}`);
    const [first] = await seed(race, [300, 200, 100]);
    const ranked = await rankedOf(race);
    const mine = ranked[0]!;
    await setHorseAchievementsApplied(race.race_id, mine.horse_id);
    await recordRaceAchievements(race, ranked, NOW, { pay_xp: false });
    expect((await getAchStats(first!.user_id)).races).toBe(0);

    await recordRaceAchievements(race, ranked, NOW, { pay_xp: false, rebuild: true });
    expect((await getAchStats(first!.user_id)).races).toBe(1);
    expect((await listAchievementGrants(first!.user_id)).map(g => g.id)).toContain('wins-1');
    expect((await getStableHorse(first!.user_id, first!.stable_horse_id))?.xp).toBe(0);
  });

  it('league fixture grants debut, swan song and giant killer', async () => {
    const org_id = `org-${randomUUID()}`;
    const league: League = {
      org_id,
      divisions: [{ name: 'Div 1', cap: 10 }, { name: 'Div 2', cap: 10 }],
      boundaries: [2],
      races_per_season: 4,
      weekdays: [1], start_local: '09:00', end_local: '17:00', tz: 'UTC', current_season: 2,
      status: 'active', created_at: 'c', creator_user_id: 'x', creator_user_name: 'x',
    };
    await putLeague(league);
    const race = makeRace({ org_id, league_id: org_id, league_season: 2, league_round: 4 });
    await putRace(race, `admin-${race.race_id}`);
    const [me] = await seed(race, [300, 100, 50]);
    const reigningHorse = (await seed(race, [100]))[0]!;
    await putSeasonResultIfAbsent({
      org_id, season: 1, champion: null,
      division_champions: [{ division: 1, name: 'Div 1', stable_horse_id: reigningHorse.stable_horse_id, horse_name: 'R' }],
      promoted: [], relegated: [], division_names: ['Div 1', 'Div 2'], finished_at: '2026-01-01T00:00:00Z',
    });
    await ensureStanding({
      org_id, season: 1, division: 1, stable_horse_id: reigningHorse.stable_horse_id, horse_name: 'R',
      user_id: reigningHorse.user_id, user_name: 'R', points: 10, season_tokens: 0, entered_at: 'e',
    });
    const ranked = await rankedOf(race);
    const league_divisions = [{
      division: 1,
      order: ranked.map((h, i) => ({
        position: i + 1, stable_horse_id: h.stable_horse_id!, horse_name: h.name, user_name: h.user_name,
        final_tokens: h.current_tokens, final_scored_tokens: h.current_tokens, points_awarded: 0,
      })),
    }];
    await recordRaceAchievements(race, ranked, NOW, { pay_xp: false, league_divisions });
    const mine = (await listAchievementGrants(me!.user_id)).map(g => g.id);
    expect(mine).toEqual(expect.arrayContaining(['league-debut', 'swan-song', 'giant-killer']));
    const theirs = (await listAchievementGrants(reigningHorse.user_id)).map(g => g.id);
    expect(theirs).not.toContain('giant-killer');
  });
});
