import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as apply from '../../src/achievements/apply.js';
import { randomUUID } from 'node:crypto';
import type { League, LeagueSeasonResult, LeagueStanding } from '@token-derby/shared';
import { leagueGrantsByUser, recordLeagueAchievements, type RolloverCtx } from '../../src/achievements/league-checks.js';
import type { FinishedHorse } from '../../src/achievements/context.js';
import { putSeasonResultIfAbsent } from '../../src/db/league-results.js';
import { deleteAllAchievements, listAchievementGrants } from '../../src/db/achievements.js';
import { getStableHorse } from '../../src/db/stable.js';
import { rolloverDueLeague } from '../../src/lib/rollover-league.js';
import { putLeague } from '../../src/db/leagues.js';
import { ensureLeagueSeason, stampFinalFixtureEnd } from '../../src/db/league-seasons.js';
import { ensureStanding, addStandingPointsForRound } from '../../src/db/league-standings.js';
import { addMember } from '../../src/db/organisations.js';
import { putHorseForTest } from '../helpers/horse-seed.js';

const league: League = {
  org_id: 'o', divisions: [{ name: 'D1', cap: 2 }, { name: 'D2', cap: 2 }, { name: 'D3', cap: 9 }], boundaries: [1, 1],
  races_per_season: 3, weekdays: [1], start_local: '09:00', end_local: '17:00', tz: 'UTC',
  current_season: 2, status: 'active', created_at: 'c', creator_user_id: 'u', creator_user_name: 'C',
};

function standing(id: string, user: string, division: number, points: number): LeagueStanding {
  return { org_id: 'o', season: 2, division, stable_horse_id: id, horse_name: id, user_id: user, user_name: user, points, season_tokens: 0, entered_at: '2026-01-01T00:00:00Z' };
}
function result(over: Partial<LeagueSeasonResult> = {}): LeagueSeasonResult {
  return { org_id: 'o', season: 2, champion: null, division_champions: [], promoted: [], relegated: [], division_names: ['D1', 'D2', 'D3'], finished_at: '2026-07-20T17:00:00.000Z', ...over };
}
function fixture(tokens: Record<string, number>): FinishedHorse[] {
  return Object.entries(tokens).sort((a, b) => b[1] - a[1]).map(([id, t], i) => ({
    stable_horse_id: id, final_scored_tokens: t, rank: i + 1, joined_at: `2026-01-01T00:0${i}:00Z`,
  }) as unknown as FinishedHorse);
}
function ctx(over: Partial<RolloverCtx> = {}): RolloverCtx {
  return {
    league, result: result(), previous: null, fixtures: [],
    standings: [standing('a', 'ua', 1, 40), standing('b', 'ub', 1, 30), standing('c', 'uc', 2, 20)],
    ...over,
  };
}

vi.mock('../../src/achievements/apply.js', async (orig) => {
  const real = await orig<typeof import('../../src/achievements/apply.js')>();
  return { ...real, applyGrants: vi.fn(real.applyGrants) };
});

describe('leagueGrantsByUser', () => {
  it('grants Division Champion and Ultimate Champion for a division-1 win', () => {
    const out = leagueGrantsByUser(ctx({ result: result({ division_champions: [{ division: 1, name: 'D1', stable_horse_id: 'a', horse_name: 'a' }] }) }));
    expect(out.get('ua')).toEqual({ stable_horse_id: 'a', grants: expect.objectContaining({ 'division-champion': 1, 'ultimate-champion': 1 }) });
  });

  it('a lower-division champion is Division Champion only', () => {
    const out = leagueGrantsByUser(ctx({ result: result({ division_champions: [{ division: 2, name: 'D2', stable_horse_id: 'c', horse_name: 'c' }] }) }));
    expect(out.get('uc')!.grants['division-champion']).toBe(1);
    expect(out.get('uc')!.grants['ultimate-champion']).toBeUndefined();
  });

  it('season-1 bottom-pool champion is not Ultimate Champion', () => {
    const c = ctx({
      result: result({ season: 1, division_champions: [{ division: 3, name: 'D3', stable_horse_id: 'a', horse_name: 'a' }] }),
      standings: [standing('a', 'ua', 3, 40), standing('b', 'ub', 3, 30), standing('c', 'uc', 3, 20)],
    });
    const g = leagueGrantsByUser(c).get('ua')!.grants;
    expect(g['division-champion']).toBe(1);
    expect(g['ultimate-champion']).toBeUndefined();
  });

  it('Promoted and Top Flight for a horse moving 2 to 1', () => {
    const g = leagueGrantsByUser(ctx({ result: result({ promoted: ['c'] }) })).get('uc')!.grants;
    expect(g).toEqual({ promoted: 1, 'top-flight': 1 });
  });

  it('Top Flight for a division-1 horse that stays up, not for a relegated one', () => {
    const out = leagueGrantsByUser(ctx({ result: result({ relegated: ['b'] }) }));
    expect(out.get('ua')!.grants['top-flight']).toBe(1);
    expect(out.get('ub')).toBeUndefined();
  });

  it('season-1 promotion into the top-flight cap earns Top Flight', () => {
    const c = ctx({
      result: result({ season: 1, promoted: ['a', 'b', 'c'] }),
      standings: [standing('a', 'ua', 3, 40), standing('b', 'ub', 3, 30), standing('c', 'uc', 3, 20)],
    });
    const out = leagueGrantsByUser(c);
    expect(out.get('ua')!.grants['top-flight']).toBe(1);
    expect(out.get('uc')!.grants['top-flight']).toBeUndefined();
  });

  it('Yo-Yo for promoted last season and relegated this one', () => {
    const c = ctx({ previous: result({ season: 1, promoted: ['c'] }), result: result({ relegated: ['c'] }) });
    expect(leagueGrantsByUser(c).get('uc')!.grants).toEqual({ 'yo-yo': 1 });
  });

  it('Great Escape for a horse in the zone before the last fixture that stays up', () => {
    // Division 1 of 3, one relegated (c). Before the last round c is bottom; b is relegated at the end.
    const standings = [standing('a', 'ua', 1, 0), standing('b', 'ub', 1, 0), standing('c', 'uc', 1, 0)];
    const fixtures = [fixture({ a: 300, b: 200, c: 100 }), fixture({ a: 300, b: 200, c: 100 }), fixture({ c: 900, a: 100, b: 50 })];
    const c = ctx({ standings, fixtures, result: result({ relegated: ['b'] }) });
    const out = leagueGrantsByUser(c);
    expect(out.get('uc')!.grants['great-escape']).toBe(1);
    expect(out.get('ub')?.grants['great-escape']).toBeUndefined();
  });

  it('no Great Escape when the horse was not in the zone', () => {
    const standings = [standing('a', 'ua', 1, 0), standing('b', 'ub', 1, 0), standing('c', 'uc', 1, 0)];
    const fixtures = [fixture({ a: 300, b: 200, c: 100 }), fixture({ a: 300, b: 200, c: 100 }), fixture({ a: 1, b: 2, c: 3 })];
    const out = leagueGrantsByUser(ctx({ standings, fixtures, result: result({ relegated: ['c'] }) }));
    for (const u of ['ua', 'ub', 'uc']) expect(out.get(u)?.grants['great-escape']).toBeUndefined();
  });

  it('two horses one jockey grants once, XP horse is the higher-placed', () => {
    const c = ctx({
      standings: [standing('a', 'ua', 1, 40), standing('a2', 'ua', 1, 30), standing('c', 'uc', 2, 20)],
      result: result({ promoted: ['c'] }),
    });
    const out = leagueGrantsByUser(c);
    expect(out.get('ua')).toEqual({ stable_horse_id: 'a', grants: { 'top-flight': 1 } });
  });

  it('under-gated season grants nothing', () => {
    const c = ctx({ standings: [standing('a', 'ua', 1, 40), standing('b', 'ub', 1, 30)], result: result({ promoted: ['b'], division_champions: [{ division: 1, name: 'D1', stable_horse_id: 'a', horse_name: 'a' }] }) });
    expect(leagueGrantsByUser(c).size).toBe(0);
  });
});

describe('recordLeagueAchievements', () => {
  let prev: string | undefined;
  beforeEach(() => { prev = process.env.ACHIEVEMENTS_LIVE; process.env.ACHIEVEMENTS_LIVE = '1'; });
  afterEach(() => { if (prev === undefined) delete process.env.ACHIEVEMENTS_LIVE; else process.env.ACHIEVEMENTS_LIVE = prev; });

  async function seeded() {
    const org = `org-${randomUUID()}`;
    const users = ['u1', 'u2', 'u3'].map((u) => `${u}-${randomUUID()}`);
    const horses = users.map((_, i) => `s${i}-${randomUUID()}`);
    for (const [i, u] of users.entries()) await putHorseForTest(u, horses[i]!);
    const standings = users.map((u, i) => ({ ...standing(horses[i]!, u, 1, 30 - i), org_id: org }));
    const res = result({ org_id: org, division_champions: [{ division: 1, name: 'D1', stable_horse_id: horses[0]!, horse_name: 'h' }] });
    await putSeasonResultIfAbsent(res);
    return { org, users, horses, c: ctx({ league: { ...league, org_id: org }, result: res, standings }) };
  }

  it('grants once and pays XP to the qualifying horse; a re-run does not double-grant', async () => {
    const { users, horses, c } = await seeded();
    await recordLeagueAchievements(c, { pay_xp: true });
    await recordLeagueAchievements(c, { pay_xp: true });
    const grants = await listAchievementGrants(users[0]!);
    expect(grants.find((g) => g.id === 'division-champion')?.count).toBe(1);
    expect(grants.find((g) => g.id === 'ultimate-champion')?.count).toBe(1);
    expect((await getStableHorse(users[0]!, horses[0]!))?.xp).toBe(150 + 400 + 100);
  });

  it('a user whose grant throws is retried on re-run; others are not regranted', async () => {
    const { users, c } = await seeded();
    c.result.promoted = [c.standings[1]!.stable_horse_id];
    const real = (await vi.importActual<typeof import('../../src/achievements/apply.js')>('../../src/achievements/apply.js')).applyGrants;
    const spy = vi.mocked(apply.applyGrants);
    spy.mockImplementation(async (i) => { if (i.user_id === users[1]) throw new Error('boom'); return real(i); });
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    await recordLeagueAchievements(c, { pay_xp: false });
    err.mockRestore();
    expect((await listAchievementGrants(users[1]!)).length).toBe(0);
    spy.mockImplementation(real);
    await recordLeagueAchievements(c, { pay_xp: false });
    expect((await listAchievementGrants(users[1]!)).find((g) => g.id === 'promoted')?.count).toBe(1);
    expect((await listAchievementGrants(users[0]!)).find((g) => g.id === 'division-champion')?.count).toBe(1);
  });

  it('rebuild grants despite markers', async () => {
    const { users, c } = await seeded();
    await recordLeagueAchievements(c, { pay_xp: false });
    await deleteAllAchievements(users[0]!);
    await recordLeagueAchievements(c, { pay_xp: false });
    expect(await listAchievementGrants(users[0]!)).toEqual([]);
    await recordLeagueAchievements(c, { pay_xp: false, rebuild: true });
    expect((await listAchievementGrants(users[0]!)).find((g) => g.id === 'division-champion')?.count).toBe(1);
  });

  it('pay_xp false records without XP', async () => {
    const { users, horses, c } = await seeded();
    await recordLeagueAchievements(c, { pay_xp: false });
    expect((await listAchievementGrants(users[0]!)).length).toBeGreaterThan(0);
    expect((await getStableHorse(users[0]!, horses[0]!))?.xp ?? 0).toBe(0);
  });
});

describe('rolloverDueLeague achievements', () => {
  let prev: string | undefined;
  beforeEach(() => { prev = process.env.ACHIEVEMENTS_LIVE; process.env.ACHIEVEMENTS_LIVE = '1'; });
  afterEach(() => { if (prev === undefined) delete process.env.ACHIEVEMENTS_LIVE; else process.env.ACHIEVEMENTS_LIVE = prev; });

  it('records season grants at rollover', async () => {
    const org = `RollAch-${randomUUID().slice(0, 6)}`;
    const lg: League = { ...league, org_id: org, current_season: 1 };
    await putLeague(lg);
    await ensureLeagueSeason(org, 1);
    await stampFinalFixtureEnd(org, 1, '2026-07-20T17:00:00.000Z');
    const users = [0, 1, 2].map(() => `u-${randomUUID()}`);
    for (const [i, u] of users.entries()) {
      const id = `s${i}-${randomUUID()}`;
      await addMember(org, u, '2026-07-01T00:00:00.000Z');
      await putHorseForTest(u, id);
      await ensureStanding({ ...standing(id, u, 3, 30 - i * 10), org_id: org, season: 1 });
      await addStandingPointsForRound(org, 1, 3, id, 0, 0, 1);
    }
    await rolloverDueLeague(lg, new Date('2026-07-20T17:05:00.000Z'));
    const grants = await listAchievementGrants(users[0]!);
    expect(grants.find((g) => g.id === 'division-champion')?.count).toBe(1);
    expect(grants.find((g) => g.id === 'ultimate-champion')).toBeUndefined();
  });
});
