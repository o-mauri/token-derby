import { describe, it, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { Horse, League, Race } from '@token-derby/shared';
import { putRace } from '../../src/db/races.js';
import { putHorse } from '../../src/db/horses.js';
import { putLeague } from '../../src/db/leagues.js';
import { addStandingPointsForRound, ensureStanding } from '../../src/db/league-standings.js';
import { putSeasonResultIfAbsent } from '../../src/db/league-results.js';
import { listTrophies } from '../../src/db/trophies.js';
import { backfillTrophies } from '../../scripts/backfill-trophies.js';

const NAMES = ['Premier', 'Championship', 'League One'];
type J = { user_id: string; stable_horse_id: string };
const jockey = (): J => ({ user_id: `u-${randomUUID()}`, stable_horse_id: `s-${randomUUID()}` });

async function seedRace(org: string, round: number, ended: string | undefined, field: [J, Partial<Horse>][]): Promise<Race> {
  const start = '2026-04-01T09:00:00.000Z';
  const race: Race = {
    race_id: `r-${randomUUID()}`, name: 'Fixture', start_time: start, end_time: ended ?? start, tz: 'UTC',
    max_participants: 30, join_code: `J${randomUUID().slice(0, 6).toUpperCase()}`, created_at: start,
    org_id: org, organisation_name: 'TestOrg', league_id: org, league_season: 1, league_round: round,
    ...(ended ? { ended_at: ended } : {}),
  };
  await putRace(race, `admin-${race.race_id}`);
  for (const [i, [j, o]] of field.entries()) {
    await putHorse(race.race_id, {
      horse_id: `h-${randomUUID()}`, stable_horse_id: j.stable_horse_id, name: `H${i}-${j.stable_horse_id.slice(2, 6)}`,
      colors: { body: '#fff', mane: '#000', tail: '#000', saddle: '#f00' }, current_tokens: 1,
      last_heartbeat: start, joined_at: start, user_id: j.user_id, user_name: `U${i}`, xp: 0, ...o,
    }, `tok-${randomUUID()}`);
  }
  return race;
}

async function standing(org: string, j: J, division: number, rounds: number[]): Promise<void> {
  await ensureStanding({
    org_id: org, season: 1, division, stable_horse_id: j.stable_horse_id, horse_name: 'x',
    user_id: j.user_id, user_name: 'U', points: 0, season_tokens: 0, entered_at: '2026-04-01T00:00:00.000Z',
  });
  for (const r of rounds) await addStandingPointsForRound(org, 1, division, j.stable_horse_id, 0, 0, r);
}

describe('backfillTrophies', () => {
  it('rebuilds race, division and season trophies, and a re-run writes nothing new', async () => {
    const org = `org-${randomUUID()}`;
    const [a, b, c, d] = [jockey(), jockey(), jockey(), jockey()] as [J, J, J, J];
    await putLeague({
      org_id: org, divisions: NAMES.map((name) => ({ name, cap: 4 })), boundaries: [1, 1], races_per_season: 3,
      weekdays: [1], start_local: '09:00', end_local: '17:00', tz: 'UTC', current_season: 2, status: 'active',
      created_at: '2026-04-01T00:00:00.000Z', creator_user_id: a.user_id, creator_user_name: 'A',
    } as League);
    await standing(org, a, 1, [1, 2]);
    await standing(org, b, 1, [1, 2]);
    await standing(org, c, 2, [1, 2]);

    // Round 1 predates final_scored_tokens; d is not in the league.
    await seedRace(org, 1, '2026-04-02T09:00:00.000Z', [
      [d, { final_tokens: 900 }], [a, { final_tokens: 800 }], [c, { final_tokens: 700 }], [b, { final_tokens: 600 }],
    ]);
    await seedRace(org, 2, '2026-04-09T09:00:00.000Z', [
      [b, { final_tokens: 500, final_scored_tokens: 500 }], [a, { final_tokens: 400, final_scored_tokens: 400 }],
      [c, { final_tokens: 300, final_scored_tokens: 300 }],
    ]);
    // Unfinished: skipped.
    await seedRace(org, 3, undefined, [[a, { final_tokens: 9999, final_scored_tokens: 9999 }]]);
    await putSeasonResultIfAbsent({
      org_id: org, season: 1, champion: null, promoted: [], relegated: [], division_names: NAMES,
      division_champions: [
        { division: 1, name: 'Premier', stable_horse_id: a.stable_horse_id, horse_name: 'x' },
        { division: 2, name: 'Championship', stable_horse_id: c.stable_horse_id, horse_name: 'x' },
      ],
      finished_at: '2026-04-30T00:00:00.000Z',
    });

    const dry = await backfillTrophies({ apply: false, org_ids: [org] });
    expect(dry.failures).toEqual([]);
    expect(dry.written).toBe(0);
    expect(await listTrophies(a.user_id)).toEqual([]);
    const kinds = (uid: string) => dry.grants.filter((g) => g.user_id === uid).map((g) => `${g.trophy.kind}${g.trophy.division ?? ''}`).sort();
    expect(kinds(d.user_id)).toEqual(['race']);
    expect(kinds(a.user_id)).toEqual(['division1', 'season1']);
    expect(kinds(b.user_id)).toEqual(['division1', 'race']);
    expect(kinds(c.user_id)).toEqual(['division2', 'division2', 'season2']);
    expect(dry.jockeys.get(c.user_id)).toEqual({ titles: { 2: 1 }, overall: 0, division: { 2: 2 } });

    const first = await backfillTrophies({ apply: true, org_ids: [org] });
    expect(first.written).toBe(dry.grants.length);
    const held = await listTrophies(c.user_id);
    expect(held.find((t) => t.kind === 'season')).toMatchObject({ division_name: 'Championship', org_name: 'TestOrg', season: 1 });
    expect(held.find((t) => t.kind === 'division')?.division_name).toBe('Championship');

    const again = await backfillTrophies({ apply: true, org_ids: [org] });
    expect(again.written).toBe(0);
    expect(await listTrophies(c.user_id)).toHaveLength(held.length);
  });
});
