import type { ApiHandler } from '../lib/http.js';
import type { GetTrophiesResponse } from '@token-derby/shared';
import { resolveCaller } from '../lib/auth.js';
import { listTrophies } from '../db/trophies.js';
import { ok, err } from '../lib/http.js';

export const handler: ApiHandler = async (event) => {
  const auth = await resolveCaller(event);
  if ('error' in auth) return err('UNAUTHENTICATED', auth.error);

  const response: GetTrophiesResponse = { trophies: await listTrophies(auth.user_id) };
  return ok(response);
};
