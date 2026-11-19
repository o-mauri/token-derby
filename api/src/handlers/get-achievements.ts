import type { ApiHandler } from '../lib/http.js';
import { ACHIEVEMENTS, type GetAchievementsResponse, type SecretAchievementId } from '@token-derby/shared';
import { resolveCaller } from '../lib/auth.js';
import { listAchievementGrants, getAchStats } from '../db/achievements.js';
import { listStableHorses } from '../db/stable.js';
import { SECRET_TEXT } from '../achievements/secrets.js';
import { ok, err } from '../lib/http.js';

export const handler: ApiHandler = async (event) => {
  const auth = await resolveCaller(event);
  if ('error' in auth) return err('UNAUTHENTICATED', auth.error);

  const [grants, stats, horses] = await Promise.all([
    listAchievementGrants(auth.user_id),
    getAchStats(auth.user_id),
    listStableHorses(auth.user_id),
  ]);

  const earned = new Set<string>(grants.map(g => g.id));
  const secretIds = ACHIEVEMENTS.filter(a => a.secret).map(a => a.id as SecretAchievementId);
  const earnedSecrets = secretIds.filter(id => earned.has(id));

  const response: GetAchievementsResponse = {
    grants,
    secrets: earnedSecrets.map(id => ({ id, ...SECRET_TEXT[id] })),
    progress: {
      races: stats.races,
      wins: stats.wins,
      podiums: stats.podiums,
      tokens: stats.tokens,
      hats: horses.reduce((n, h) => n + (h.hats?.length ?? 0), 0),
    },
    hidden_secrets: secretIds.length - earnedSecrets.length,
  };
  return ok(response);
};
