import type { CanMatchFn, Route, Routes, UrlSegment } from '@angular/router';
import { ORG_NAME_PATTERN } from '@token-derby/shared';
import { RACE_CODE_PATTERN } from '../route-patterns';

// The URL segment that fills the route's `:name` parameter.
function param(route: Route, segments: UrlSegment[], name: string): string {
  const at = (route.path ?? '').split('/').indexOf(`:${name}`);
  return at < 0 ? '' : (segments[at]?.path ?? '');
}

/** Only valid org names reach a board; anything else falls through to not-found. */
export const marketOrgGuard: CanMatchFn = (route, segments) => ORG_NAME_PATTERN.test(param(route, segments, 'org'));

/** Only well-formed join codes reach a race's board; anything else falls through to not-found. */
export const marketCodeGuard: CanMatchFn = (route, segments) => RACE_CODE_PATTERN.test(param(route, segments, 'code'));

const board = () => import('./board.page').then((m) => m.BoardPage);

export const MARKET_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./market-shell').then((m) => m.MarketShell),
    children: [
      { path: '', pathMatch: 'full', loadComponent: () => import('./picker.page').then((m) => m.PickerPage) },
      { path: ':org', canMatch: [marketOrgGuard], loadComponent: board },
      { path: ':org/:code', canMatch: [marketOrgGuard, marketCodeGuard], loadComponent: board },
      { path: ':org/:code/:market', canMatch: [marketOrgGuard, marketCodeGuard], loadComponent: () => import('./chart.page').then((m) => m.ChartPage) },
    ],
  },
];
