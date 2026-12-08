import { DOCUMENT, inject } from '@angular/core';
import { HttpResponse, type HttpInterceptorFn } from '@angular/common/http';
import { of } from 'rxjs';
import { PREVIEW_JOCKEY, PREVIEW_STABLE, previewAchievements, previewTrophies } from './paddock-fixture';

/** Answers the paddock endpoints from fixtures; ?achievements=none or ?trophies=none shows a jockey with none yet. */
export const paddockFixtureInterceptor: HttpInterceptorFn = (req, next) => {
  const params = new URLSearchParams(inject(DOCUMENT).defaultView?.location.search ?? '');
  const ok = (body: unknown) => of(new HttpResponse({ status: 200, body }));
  if (req.method !== 'GET') return next(req);
  if (req.url === '/api/jockey/me') return ok(PREVIEW_JOCKEY);
  if (req.url === '/api/jockey/me/horses') return ok({ horses: PREVIEW_STABLE });
  if (req.url === '/api/jockey/me/achievements') return ok(previewAchievements(params.get('achievements') === 'none'));
  if (req.url === '/api/jockey/me/trophies') return ok(previewTrophies(params.get('trophies') === 'none'));
  return next(req);
};
