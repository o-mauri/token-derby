import type { ApiHandler } from '../lib/http.js';
import { HATS, type HatCatalogResponse } from '@token-derby/shared';
import { ok } from '../lib/http.js';

// Public and ungated: a CLI of any age reads this to draw hats it was built without.
export const handler: ApiHandler = async () => {
  const res = ok<HatCatalogResponse>({ hats: HATS });
  return { ...res, headers: { ...res.headers, 'cache-control': 'public, max-age=300' } };
};
