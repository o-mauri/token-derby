import { HttpResponse, type HttpInterceptorFn } from '@angular/common/http';
import { of } from 'rxjs';
import type { GetMarketHistoryResponse, RaceSummary } from '@token-derby/shared';
import { marketHistory, marketRace, marketRaces, marketSummary, openMarkets } from './market-fixture';

export const MARKET_PREVIEW_ORG = 'Acme';
const HOUR = 3_600_000;

type Preview = { status: RaceSummary['status']; startInMs: number; history: boolean };
// One race per state the market pages can be in.
const RACES: Record<string, Preview> = {
  LIVE: { status: 'live', startInMs: -2 * HOUR, history: true },
  DONE: { status: 'finished', startInMs: -9 * HOUR, history: true },
  SOON: { status: 'pending', startInMs: HOUR, history: false },
  NOHIST: { status: 'finished', startInMs: -30 * HOUR, history: false },
};
export const MARKET_PREVIEW_CODES = Object.keys(RACES);

/** The fixture history, re-based so a finished race's last row lands in its finish minute. */
function historyFor(code: string): GetMarketHistoryResponse {
  const race = RACES[code]!;
  if (!race.history) return { history: [] };
  const end = race.status === 'finished' ? Date.now() + race.startInMs + 8 * HOUR : Date.now();
  const { history } = marketHistory();
  const last = Math.floor(end / 60_000);
  return { history: history.map((s, i) => ({ ...s, race_id: code, bucket: last - (history.length - 1 - i) * 5, computed_at: new Date((last - (history.length - 1 - i) * 5) * 60_000).toISOString() })) };
}

/** Answers the market pages from fixtures: org Acme with a live, a finished, an upcoming and a finished-without-history race. */
export const marketFixtureInterceptor: HttpInterceptorFn = (req, next) => {
  const ok = (body: unknown) => of(new HttpResponse({ status: 200, body }));
  if (req.url === '/api/organisations') return ok({ organisations: [{ org_id: 'o1', org_name: MARKET_PREVIEW_ORG }] });
  if (req.url === `/api/organisations/${MARKET_PREVIEW_ORG}/races`) {
    return ok(marketRaces(MARKET_PREVIEW_ORG, MARKET_PREVIEW_CODES.map((c) => marketSummary(c, RACES[c]!.status, RACES[c]!.startInMs))));
  }
  const m = /^\/api\/races\/([A-Z]+)(\/markets(\/history)?)?$/.exec(req.url);
  const race = m && RACES[m[1]!];
  if (!m || !race) return next(req);
  if (m[3]) return ok(historyFor(m[1]!));
  if (m[2]) return ok(race.status === 'live' ? openMarkets() : { open: false });
  return ok(marketRace(m[1]!, race.status, MARKET_PREVIEW_ORG, { start_time: new Date(Date.now() + race.startInMs).toISOString() }));
};
