import { describe, it, expect, afterEach, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { AchievementId, CollectedHat, StableHorse } from '@token-derby/shared';
import { hatGrants } from '../../src/achievements/hat-checks.js';
import { handler as rollHandler } from '../../src/handlers/roll-hat.js';
import { listAchievementGrants } from '../../src/db/achievements.js';
import { awardHorseXp } from '../../src/db/stable.js';
import { thresholdForLevel } from '@token-derby/shared';
import { makeUser, makeHorse } from '../helpers/auth-helper.js';
import { CURRENT_CLI_VERSION } from '../helpers/cli-version.js';

vi.mock('../../src/lib/roll-hat.js', async (orig) => {
  const real = await orig<typeof import('../../src/lib/roll-hat.js')>();
  return {
    ...real,
    rollHat: () => ({
      result: 'hat',
      collected: { id: 'flat_cap', variant: 0, obtained_at: '2026-01-01T00:00:00Z' },
    }),
  };
});

const hat = (id: string): CollectedHat => ({ id, variant: 0, obtained_at: '2026-01-01T00:00:00Z' }) as CollectedHat;
const horse = (hats: CollectedHat[]) => ({ stable_horse_id: randomUUID(), hats }) as unknown as StableHorse;
const commons = (n: number) => Array.from({ length: n }, () => hat('flat_cap'));

describe('hatGrants', () => {
  it('fifth hat grants hats-5 only', () => {
    const held = new Set<AchievementId>(['hats-1']);
    expect(hatGrants([horse(commons(3)), horse(commons(2))], held)).toEqual({ 'hats-5': 1 });
  });

  it('first epic hat grants epic-find', () => {
    const epic = hatId('epic');
    const g = hatGrants([horse([hat(epic)])], new Set(['hats-1']));
    expect(g).toEqual({ 'epic-find': 1 });
  });

  it('limited hat counts toward hats but not a rarity find', () => {
    const g = hatGrants([horse([hat(hatId('limited'))])], new Set());
    expect(g).toEqual({ 'hats-1': 1 });
  });

  it('held achievements are not regranted', () => {
    const held = new Set<AchievementId>(['hats-1', 'rare-find']);
    expect(hatGrants([horse([hat(hatId('rare'))])], held)).toEqual({});
  });
});

import { HATS } from '@token-derby/shared';
function hatId(rarity: string): string {
  return HATS.find((h) => h.rarity === rarity)!.id;
}

describe('roll-hat handler', () => {
  afterEach(() => { delete process.env.ACHIEVEMENTS_LIVE; });

  async function roll(live: boolean) {
    if (live) process.env.ACHIEVEMENTS_LIVE = '1';
    const user = await makeUser(`HatAch_${randomUUID().slice(0, 6)}`);
    const h = await makeHorse(user, 'Storm');
    await awardHorseXp(user.user_id, h.stable_horse_id, thresholdForLevel(2));
    const res = await rollHandler({
      version: '2.0', routeKey: 'POST /roll', rawPath: '/roll', rawQueryString: '',
      pathParameters: { stable_horse_id: h.stable_horse_id },
      headers: { 'content-type': 'application/json', 'x-cli-version': CURRENT_CLI_VERSION, 'x-user-id': user.user_id, 'x-user-token': user.secret_token },
      requestContext: {} as any, isBase64Encoded: false,
    });
    expect(res.statusCode).toBe(200);
    return listAchievementGrants(user.user_id);
  }

  it('rolling a hat with flag on records hats-1', async () => {
    const grants = await roll(true);
    expect(grants.map((g) => g.id)).toContain('hats-1');
  });

  it('records nothing with the flag off', async () => {
    expect(await roll(false)).toEqual([]);
  });
});
