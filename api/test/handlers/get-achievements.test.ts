import { describe, it, expect } from 'vitest';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { randomUUID } from 'node:crypto';
import { ACHIEVEMENTS, type SecretAchievementId, type StableHorse } from '@token-derby/shared';
import { handler as getAchievements } from '../../src/handlers/get-achievements.js';
import { createUserWithEmail } from '../../src/db/identities.js';
import { putDevice } from '../../src/db/devices.js';
import { putStableHorse } from '../../src/db/stable.js';
import { grantAchievement, updateAchStats } from '../../src/db/achievements.js';
import { SECRET_TEXT } from '../../src/achievements/secrets.js';

const SECRET_IDS = ACHIEVEMENTS.filter(a => a.secret).map(a => a.id as SecretAchievementId);

function evt(userId: string, token: string): APIGatewayProxyEventV2 {
  return {
    version: '2.0', routeKey: 'GET /jockey/me/achievements', rawPath: '/jockey/me/achievements', rawQueryString: '',
    headers: { 'x-user-id': userId, 'x-user-token': token },
    requestContext: {} as any, isBase64Encoded: false,
  };
}

async function makeUser(): Promise<{ user_id: string; token: string }> {
  const user_id = randomUUID();
  const token = `ach-tok-${user_id}`;
  await createUserWithEmail({ user_id, email: `${user_id}@example.com`, idp_sub: `sub-${user_id}`, display_name: 'Ach' });
  await putDevice({ user_id, token, label: 'laptop' });
  return { user_id, token };
}

function horse(id: string, hats: number): StableHorse {
  return {
    stable_horse_id: id, name: id, colors: { body: '#1', mane: '#2', tail: '#3', saddle: '#4' },
    created_at: new Date().toISOString(), xp: 0,
    hats: Array.from({ length: hats }, () => ({ id: 'top-hat', obtained_at: new Date().toISOString() })) as any,
  };
}

describe('get-achievements handler', () => {
  it('401 without auth', async () => {
    const res: any = await getAchievements({ ...evt('', ''), headers: {} });
    expect(res.statusCode).toBe(401);
  });

  it('returns grants and progress', async () => {
    const { user_id, token } = await makeUser();
    await grantAchievement(user_id, 'racer', 2, new Date().toISOString());
    await updateAchStats(user_id, (s) => ({ ...s, races: 5, wins: 2, podiums: 3, tokens: 1234 }));
    await putStableHorse(user_id, horse('h1', 2));
    await putStableHorse(user_id, horse('h2', 1));

    const res: any = await getAchievements(evt(user_id, token));
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.grants.map((g: any) => g.id)).toContain('racer');
    expect(body.progress).toEqual({ races: 5, wins: 2, podiums: 3, tokens: 1234, hats: 3 });
  });

  it('locked secrets are only counted', async () => {
    const { user_id, token } = await makeUser();
    const res: any = await getAchievements(evt(user_id, token));
    const body = JSON.parse(res.body);
    expect(body.secrets).toEqual([]);
    expect(body.hidden_secrets).toBe(SECRET_IDS.length);
    for (const { name, description } of Object.values(SECRET_TEXT)) {
      expect(res.body).not.toContain(name);
      expect(res.body).not.toContain(description);
    }
  });

  it('earned secret includes its text and only its text', async () => {
    const { user_id, token } = await makeUser();
    const [mine, ...rest] = SECRET_IDS;
    await grantAchievement(user_id, mine!, 1, new Date().toISOString());
    const res: any = await getAchievements(evt(user_id, token));
    const body = JSON.parse(res.body);
    expect(body.secrets).toEqual([{ id: mine, ...SECRET_TEXT[mine!] }]);
    expect(body.hidden_secrets).toBe(SECRET_IDS.length - 1);
    expect(body.grants.map((g: any) => g.id)).toContain(mine);
    for (const id of rest) {
      expect(res.body).not.toContain(SECRET_TEXT[id].name);
      expect(res.body).not.toContain(SECRET_TEXT[id].description);
    }
  });
});
