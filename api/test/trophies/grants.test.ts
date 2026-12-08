import { describe, it, expect } from 'vitest';
import { trophyTier } from '@token-derby/shared';
import { raceTrophies, seasonTrophies } from '../../src/trophies/grants.js';
import type { LeagueRaceResult } from '../../src/lib/score-league-race.js';

const race = { race_id: 'r1', league_id: 'org1', league_season: 2, league_round: 3 };
const names = ['Premier', 'Championship', 'League One'];
function ord(stable_horse_id: string, position: number) {
  return { position, stable_horse_id, horse_name: `H-${stable_horse_id}`, user_name: 'U', final_tokens: 1, final_scored_tokens: 1, points_awarded: 0 };
}
const divisions = (...d: Array<[number, string[]]>): LeagueRaceResult['divisions'] =>
  d.map(([division, ids]) => ({ division, order: ids.map((id, i) => ord(id, i + 1)) }));
const h = (id: string, user_id?: string) => ({ user_id, stable_horse_id: id, name: `H-${id}` });

describe('trophyTier', () => {
  it('maps divisions to tiers', () => {
    expect([1, 2, 3, 4, 9].map(trophyTier)).toEqual([1, 2, 3, 3, 3]);
    expect(trophyTier(null)).toBe(1);
  });
});

describe('raceTrophies', () => {
  it('grants race + division to an overall winner, division only to other division winners', () => {
    const out = raceTrophies({
      race, org_name: 'Org', ended_at: 'T', division_names: names,
      ranked: [h('a', 'ua'), h('b', 'ub'), h('c', 'uc')],
      divisions: divisions([1, ['a']], [2, ['b']], [3, ['c']]),
    });
    expect(out.map(g => [g.user_id, g.trophy.kind, g.trophy.division])).toEqual([
      ['ua', 'race', null], ['ua', 'division', 1], ['ub', 'division', 2], ['uc', 'division', 3],
    ]);
    expect(out[1]!.trophy).toMatchObject({
      org_id: 'org1', org_name: 'Org', season: 2, round: 3, race_id: 'r1', at: 'T',
      division_name: 'Premier', stable_horse_id: 'a', horse_name: 'H-a',
    });
  });

  it('skips horses without a user', () => {
    const out = raceTrophies({
      race, org_name: 'Org', ended_at: 'T', division_names: names,
      ranked: [h('a'), h('b', 'ub')], divisions: divisions([3, ['a', 'b']]),
    });
    expect(out).toEqual([]);
  });

  it('is empty for a non-league race', () => {
    expect(raceTrophies({
      race: { race_id: 'r' }, org_name: 'O', ended_at: 'T', division_names: names,
      ranked: [h('a', 'ua')], divisions: divisions([3, ['a']]),
    })).toEqual([]);
  });

  it('season 1 single division 3 gives a lower-division trophy', () => {
    const out = raceTrophies({
      race: { ...race, league_season: 1 }, org_name: 'O', ended_at: 'T', division_names: names,
      ranked: [h('a', 'ua'), h('b', 'ub')], divisions: divisions([3, ['b', 'a']]),
    });
    expect(out.filter(g => g.trophy.kind === 'division').map(g => [g.user_id, g.trophy.division])).toEqual([['ub', 3]]);
  });
});

describe('seasonTrophies', () => {
  const standings = [{ stable_horse_id: 'a', user_id: 'ua' }, { stable_horse_id: 'c', user_id: 'uc' }];
  it('maps each champion to its owner', () => {
    const out = seasonTrophies({
      org_id: 'org1', org_name: 'Org', standings,
      result: {
        season: 4, finished_at: 'F',
        division_champions: [
          { division: 1, name: 'Premier', stable_horse_id: 'a', horse_name: 'Ha' },
          { division: 2, name: 'Championship', stable_horse_id: 'zz', horse_name: 'Hz' },
          { division: 3, name: 'League One', stable_horse_id: 'c', horse_name: 'Hc' },
        ],
      },
    });
    expect(out).toEqual([
      { user_id: 'ua', trophy: { kind: 'season', division: 1, division_name: 'Premier', org_id: 'org1', org_name: 'Org', season: 4, stable_horse_id: 'a', horse_name: 'Ha', at: 'F' } },
      { user_id: 'uc', trophy: { kind: 'season', division: 3, division_name: 'League One', org_id: 'org1', org_name: 'Org', season: 4, stable_horse_id: 'c', horse_name: 'Hc', at: 'F' } },
    ]);
  });

  it('season 1 single div-3 champion', () => {
    const out = seasonTrophies({
      org_id: 'o', org_name: 'O', standings,
      result: { season: 1, finished_at: 'F', division_champions: [{ division: 3, name: 'League One', stable_horse_id: 'c', horse_name: 'Hc' }] },
    });
    expect(out).toHaveLength(1);
    expect(out[0]!.trophy.division).toBe(3);
  });
});
