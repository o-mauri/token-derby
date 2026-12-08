import { describe, it, expect, vi, afterEach } from 'vitest';
import { randomUUID } from 'node:crypto';
import { DeleteCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import type { Horse, Race } from '@token-derby/shared';
import { putRace } from '../../src/db/races.js';
import { putHorse } from '../../src/db/horses.js';
import { ddb, TABLE } from '../../src/db/client.js';
import { stableHorseKey } from '../../src/db/keys.js';
import { getStableHorse } from '../../src/db/stable.js';
import { getAchStats, listAchievementGrants } from '../../src/db/achievements.js';
import { backfillAchievements } from '../../scripts/backfill-achievements.js';
import { putHorseForTest } from '../helpers/horse-seed.js';
import { putLeague } from '../../src/db/leagues.js';
import { putSeasonResultIfAbsent } from '../../src/db/league-results.js';
import { ensureStanding, listSeasonStandings } from '../../src/db/league-standings.js';
import { achievementById, HATS, type League } from '@token-derby/shared';

const hatOf = (rarity: string) => HATS.find((h) => h.rarity === rarity)!.id;

// applyGrants throws for the user named here, so a failure can be forced.
const failFor = vi.hoisted(() => ({ user_id: '' }));
vi.mock('../../src/achievements/apply.js', async (orig) => {
  const real = await orig<typeof import('../../src/achievements/apply.js')>();
  return {
    ...real,
    applyGrants: (async (args) => {
      if (args.user_id === failFor.user_id) throw new Error('forced failure');
      return real.applyGrants(args);
    }) as typeof real.applyGrants,
  };
});

type Jockey = { user_id: string; stable_horse_id: string };

async function jockeys(n: number): Promise<Jockey[]> {
  const out: Jockey[] = [];
  for (let i = 0; i < n; i++) {
    const j = { user_id: `u-${randomUUID()}`, stable_horse_id: `s-${randomUUID()}` };
    await putHorseForTest(j.user_id, j.stable_horse_id);
    out.push(j);
  }
  return out;
}

// A finished race ending at `ended`; `field` is in finishing order.
async function seedFinished(org_id: string, ended: string, field: Jockey[], o: Partial<Race> = {}): Promise<Race> {
  const endMs = Date.parse(ended);
  const start = new Date(endMs - 8 * 3_600_000).toISOString();
  const race: Race = {
    race_id: `r-${randomUUID()}`, name: 'Backfill', start_time: start, end_time: ended, tz: 'UTC',
    max_participants: 30, join_code: `J${randomUUID().slice(0, 6).toUpperCase()}`,
    created_at: start, org_id, ended_at: ended, ...o,
  };
  await putRace(race, `admin-${race.race_id}`);
  for (const [i, j] of field.entries()) {
    const t = (field.length - i) * 1000;
    const h: Horse = {
      horse_id: `h-${randomUUID()}`, stable_horse_id: j.stable_horse_id, name: `H${i}`,
      colors: { body: '#fff', mane: '#000', tail: '#000', saddle: '#f00' },
      current_tokens: t, final_tokens: t, final_scored_tokens: t,
      last_heartbeat: ended, joined_at: start, user_id: j.user_id, user_name: `U${i}`, xp: 0,
    };
    await putHorse(race.race_id, h, `tok-${h.horse_id}`);
  }
  return race;
}

const at = (h: number) => new Date(Date.UTC(2026, 3, 1, 9) + h * 3_600_000).toISOString();

describe('backfillAchievements', () => {
  it('backfill is idempotent and pays no XP', async () => {
    const org = `org-${randomUUID()}`;
    const js = await jockeys(3);
    const [a, b, c] = js as [Jockey, Jockey, Jockey];
    for (let i = 0; i < 5; i++) await seedFinished(org, at(i * 24), [a, b, c]);
    // Two jockeys only: invalid, adds nothing.
    await seedFinished(org, at(200), [a, b]);

    await backfillAchievements({ apply: true, org_ids: [org] });
    const first = await listAchievementGrants(a.user_id);
    expect(first.map((g) => g.id)).toContain('races-1');
    expect((await getAchStats(a.user_id)).races).toBe(5);

    await backfillAchievements({ apply: true, org_ids: [org] });
    expect(await listAchievementGrants(a.user_id)).toEqual(first);
    expect((await getAchStats(a.user_id)).races).toBe(5);
    for (const j of js) expect((await getStableHorse(j.user_id, j.stable_horse_id))?.xp).toBe(0);
  });

  it('dry run writes nothing', async () => {
    const org = `org-${randomUUID()}`;
    const [a, b, c] = (await jockeys(3)) as [Jockey, Jockey, Jockey];
    await seedFinished(org, at(0), [a, b, c]);
    const res = await backfillAchievements({ apply: false, org_ids: [org] });
    expect(res.users).toBe(3);
    expect(await listAchievementGrants(a.user_id)).toEqual([]);
  });

  it("deleted horse's races still count toward races-*", async () => {
    const org = `org-${randomUUID()}`;
    const [a, b, c] = (await jockeys(3)) as [Jockey, Jockey, Jockey];
    await seedFinished(org, at(0), [a, b, c]);
    await ddb.send(new DeleteCommand({ TableName: TABLE, Key: stableHorseKey(a.user_id, a.stable_horse_id) }));

    await backfillAchievements({ apply: true, org_ids: [org] });
    expect((await listAchievementGrants(a.user_id)).map((g) => g.id)).toContain('races-1');
    expect((await getAchStats(a.user_id)).races).toBe(1);
  });

  it('streaks rebuild in finish order', async () => {
    const org = `org-${randomUUID()}`;
    const [a, b, c] = (await jockeys(3)) as [Jockey, Jockey, Jockey];
    // Seeded out of order: the loss finished first, then three straight wins.
    await seedFinished(org, at(24), [a, b, c]);
    await seedFinished(org, at(48), [a, b, c]);
    await seedFinished(org, at(72), [a, b, c]);
    await seedFinished(org, at(0), [b, a, c]);

    await backfillAchievements({ apply: true, org_ids: [org] });
    expect((await getAchStats(a.user_id)).win_streak).toBe(3);
    expect((await listAchievementGrants(a.user_id)).map((g) => g.id)).toContain('hat-trick');
  });

  it('grants every backfillable achievement outside in-race, with full stats', async () => {
    const org = `org-${randomUUID()}`;
    const [a, b, c, d, e] = (await jockeys(5)) as [Jockey, Jockey, Jockey, Jockey, Jockey];
    // a wins three in a row, b is 2nd each time, e is last of five.
    for (let i = 0; i < 3; i++) await seedFinished(org, at(i * 24), [a, b, c, d, e]);
    await ddb.send(new PutCommand({
      TableName: TABLE,
      Item: { ...stableHorseKey(a.user_id, a.stable_horse_id), user_id: a.user_id, stable_horse_id: a.stable_horse_id,
        name: 'A', xp: 0, hats: [{ id: hatOf('rare'), variant: 0, obtained_at: at(0) }] },
    }));

    const res = await backfillAchievements({ apply: true, org_ids: [org] });
    expect(res.failures).toEqual([]);
    const ids = (await listAchievementGrants(a.user_id)).map((g) => g.id);
    expect(ids).toEqual(expect.arrayContaining(['races-1', 'wins-1', 'podiums-1', 'hats-1', 'hat-trick']));
    expect((await listAchievementGrants(b.user_id)).find((g) => g.id === 'bridesmaid')?.count).toBe(3);
    expect((await listAchievementGrants(e.user_id)).map((g) => g.id)).toContain('wooden-spoon');
    for (const j of [a, b, c, d, e]) {
      for (const g of await listAchievementGrants(j.user_id)) {
        const def = achievementById(g.id);
        expect(def.backfill && def.section !== 'in-race', g.id).toBe(true);
      }
    }
    expect(await getAchStats(a.user_id)).toMatchObject({ races: 3, wins: 3, podiums: 3, tokens: 15000, win_streak: 3, podium_streak: 3 });
    expect(await getAchStats(b.user_id)).toMatchObject({ races: 3, wins: 0, podiums: 3, nemesis_user_id: a.user_id, nemesis_run: 3 });
    expect((await getStableHorse(a.user_id, a.stable_horse_id))?.xp).toBe(0);
  });

  it('replays league fixtures and finished seasons without touching standings', async () => {
    const org = `org-${randomUUID()}`;
    const [a, b, c] = (await jockeys(3)) as [Jockey, Jockey, Jockey];
    const league: League = {
      org_id: org, divisions: [{ name: 'Div 1', cap: 2 }, { name: 'Div 2', cap: 10 }], boundaries: [1],
      races_per_season: 1, weekdays: [1], start_local: '09:00', end_local: '17:00', tz: 'UTC',
      current_season: 2, status: 'active', created_at: 'c', creator_user_id: 'x', creator_user_name: 'x',
    };
    await putLeague(league);
    for (const [j, division] of [[a, 2], [b, 1], [c, 1]] as const) {
      await ensureStanding({
        org_id: org, season: 1, division, stable_horse_id: j.stable_horse_id, horse_name: 'H',
        user_id: j.user_id, user_name: 'U', points: 0, season_tokens: 0, entered_at: 'e', scored_rounds: [1],
      } as Parameters<typeof ensureStanding>[0]);
    }
    // 2nd overall, but 1st in division 2 on the final round.
    await seedFinished(org, at(0), [b, a, c], { league_id: org, league_season: 1, league_round: 1 });
    await putSeasonResultIfAbsent({
      org_id: org, season: 1, champion: null, promoted: [a.stable_horse_id], relegated: [c.stable_horse_id],
      division_champions: [
        { division: 1, name: 'Div 1', stable_horse_id: b.stable_horse_id, horse_name: 'H' },
        { division: 2, name: 'Div 2', stable_horse_id: a.stable_horse_id, horse_name: 'H' },
      ],
      division_names: ['Div 1', 'Div 2'], finished_at: at(10),
    });

    const res = await backfillAchievements({ apply: true, org_ids: [org] });
    expect(res.failures).toEqual([]);
    const ids = (await listAchievementGrants(a.user_id)).map((g) => g.id);
    expect(ids).toEqual(expect.arrayContaining(['races-1', 'league-debut', 'swan-song', 'division-champion', 'promoted', 'top-flight']));
    expect((await listAchievementGrants(b.user_id)).map((g) => g.id)).toContain('ultimate-champion');
    expect((await getAchStats(a.user_id)).league_fixtures).toBe(1);
    expect((await listSeasonStandings(org, 1)).every((s) => s.points === 0)).toBe(true);

    // Rebuilding again leaves the same rows, not doubled counts.
    const before = await listAchievementGrants(a.user_id);
    await backfillAchievements({ apply: true, org_ids: [org] });
    expect(await listAchievementGrants(a.user_id)).toEqual(before);
  });

  describe('failures', () => {
    afterEach(() => { failFor.user_id = ''; });

    it('reports a failed user per race and keeps rebuilding the others', async () => {
      const org = `org-${randomUUID()}`;
      const [a, b, c] = (await jockeys(3)) as [Jockey, Jockey, Jockey];
      const race = await seedFinished(org, at(0), [a, b, c]);
      failFor.user_id = b.user_id;
      const errors = vi.spyOn(console, 'error').mockImplementation(() => {});

      const res = await backfillAchievements({ apply: true, org_ids: [org] });
      errors.mockRestore();
      expect(res.failures).toContainEqual({ source: `race ${race.race_id}`, user_id: b.user_id, error: 'forced failure' });
      expect(res.failures.every((f) => f.user_id === b.user_id)).toBe(true);
      expect((await listAchievementGrants(a.user_id)).map((g) => g.id)).toContain('races-1');
    });

    it('has no failures on a clean run', async () => {
      const org = `org-${randomUUID()}`;
      const [a, b, c] = (await jockeys(3)) as [Jockey, Jockey, Jockey];
      await seedFinished(org, at(0), [a, b, c]);
      expect((await backfillAchievements({ apply: true, org_ids: [org] })).failures).toEqual([]);
    });
  });
});
