import { describe, it, expect } from 'vitest';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { randomUUID } from 'node:crypto';
import type { Trophy } from '@token-derby/shared';
import { handler as getTrophies } from '../../src/handlers/get-trophies.js';
import { createUserWithEmail } from '../../src/db/identities.js';
import { putDevice } from '../../src/db/devices.js';
import { putTrophyIfAbsent } from '../../src/db/trophies.js';

function evt(userId: string, token: string): APIGatewayProxyEventV2 {
  return {
    version: '2.0', routeKey: 'GET /jockey/me/trophies', rawPath: '/jockey/me/trophies', rawQueryString: '',
    headers: { 'x-user-id': userId, 'x-user-token': token },
    requestContext: {} as any, isBase64Encoded: false,
  };
}

async function makeUser(): Promise<{ user_id: string; token: string }> {
  const user_id = randomUUID();
  const token = `troph-tok-${user_id}`;
  await createUserWithEmail({ user_id, email: `${user_id}@example.com`, idp_sub: `sub-${user_id}`, display_name: 'Troph' });
  await putDevice({ user_id, token, label: 'laptop' });
  return { user_id, token };
}

const t = (over: Partial<Trophy>): Trophy => ({
  kind: 'race', division: null, division_name: 'Overall', org_id: 'o', org_name: 'O', season: 1,
  round: 1, race_id: 'r1', stable_horse_id: 's', horse_name: 'H', at: '2026-12-01T00:00:00.000Z', ...over,
});

describe('get-trophies handler', () => {
  it('401 without auth', async () => {
    const res: any = await getTrophies({ ...evt('', ''), headers: {} });
    expect(res.statusCode).toBe(401);
  });

  it('returns an empty list for a jockey with no trophies', async () => {
    const { user_id, token } = await makeUser();
    const res: any = await getTrophies(evt(user_id, token));
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ trophies: [] });
  });

  it('returns only the caller trophies, newest first', async () => {
    const me = await makeUser();
    const other = await makeUser();
    await putTrophyIfAbsent(me.user_id, t({ race_id: 'a', at: '2026-12-01T00:00:00.000Z' }));
    await putTrophyIfAbsent(me.user_id, t({ race_id: 'b', at: '2026-12-03T00:00:00.000Z' }));
    await putTrophyIfAbsent(other.user_id, t({ race_id: 'x', at: '2026-12-05T00:00:00.000Z' }));

    const res: any = await getTrophies(evt(me.user_id, me.token));
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body).trophies.map((x: Trophy) => x.race_id)).toEqual(['b', 'a']);
  });
});
