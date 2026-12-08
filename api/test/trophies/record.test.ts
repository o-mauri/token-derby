import { describe, it, expect, vi, afterEach } from 'vitest';
import type { Trophy } from '@token-derby/shared';

const put = vi.hoisted(() => vi.fn());
vi.mock('../../src/db/trophies.js', () => ({ putTrophyIfAbsent: put }));

import { recordSeasonTrophies } from '../../src/trophies/record.js';

const result = {
  season: 2, finished_at: 'T',
  division_champions: [
    { division: 1, stable_horse_id: 'a', horse_name: 'A', user_name: 'UA' },
    { division: 2, stable_horse_id: 'b', horse_name: 'B', user_name: 'UB' },
    { division: 3, stable_horse_id: 'c', horse_name: 'C', user_name: 'UC' },
  ],
} as never;
const standings = [{ stable_horse_id: 'a', user_id: 'ua' }, { stable_horse_id: 'b', user_id: 'ub' }, { stable_horse_id: 'c', user_id: 'uc' }];

afterEach(() => vi.restoreAllMocks());

describe('recordSeasonTrophies', () => {
  it('keeps granting the other winners when one write throws, and logs it', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const held: [string, Trophy][] = [];
    put.mockReset().mockImplementation(async (user_id: string, trophy: Trophy) => {
      if (user_id === 'ub') throw new Error('boom');
      held.push([user_id, trophy]);
      return true;
    });
    await expect(recordSeasonTrophies({ org_id: 'o', org_name: 'Org', result, standings })).resolves.toBeUndefined();
    expect(put).toHaveBeenCalledTimes(3);
    expect(held.map(([u]) => u).sort()).toEqual(['ua', 'uc']);
    expect(err).toHaveBeenCalledTimes(1);
    expect(err.mock.calls[0]![1]).toMatchObject({ user_id: 'ub', kind: 'season' });
  });
});
