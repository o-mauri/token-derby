import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { RESIZE_OBSERVER, apiErrors } from '@token-derby/ui';
import { routes } from '../app.routes';
import { MemoryStorage } from '../session/memory-storage';
import { SESSION_STORAGE } from '../session/session-storage';
import { marketHistory, marketRace, marketRaces, marketSummary, openMarkets } from '../preview/market-fixture';

const HOUR = 3_600_000;
const tick = () => new Promise<void>((r) => setTimeout(r, 0));
type Reply = unknown | { status: number; code: string };
const missing = (code: string) => ({ status: 404, code });

async function open(url: string) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes, withComponentInputBinding()),
      provideHttpClient(withInterceptors([apiErrors])),
      provideHttpClientTesting(),
      { provide: SESSION_STORAGE, useValue: new MemoryStorage() },
      { provide: RESIZE_OBSERVER, useValue: null },
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url);
  const http = TestBed.inject(HttpTestingController);
  const settle = async () => { for (let i = 0; i < 3; i++) { await tick(); await harness.fixture.whenStable(); } };
  await settle();
  /** Answers every request the page makes from `replies`, round after round, until it asks for nothing new. */
  const serve = async (replies: Record<string, Reply>) => {
    for (let round = 0; round < 8; round++) {
      const pending = http.match((req) => req.url in replies);
      if (!pending.length) break;
      for (const req of pending) {
        const reply = replies[req.request.url] as { status?: number; code?: string };
        if (typeof reply?.status === 'number') req.flush({ code: reply.code, message: 'x' }, { status: reply.status, statusText: 'Error' });
        else req.flush(reply as object);
      }
      await settle();
    }
  };
  return { harness, http, settle, serve, el: () => harness.routeNativeElement as HTMLElement, router: () => TestBed.inject(Router) };
}

const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const crumbs = (el: HTMLElement) => [...el.querySelectorAll('td-crumbs .part')].map((p) => text(p));

const LIVE = {
  '/api/organisations/Acme/races': marketRaces('Acme', [marketSummary('LIVE1', 'live', -2 * HOUR), marketSummary('OLD', 'finished', -30 * HOUR)]),
  '/api/races/LIVE1': marketRace('LIVE1', 'live'),
  '/api/races/LIVE1/markets': openMarkets(),
};

describe('BoardPage', () => {
  it('shows the loader until data arrives and removes it after', async () => {
    const { el, serve } = await open('/market/Acme');
    expect(el().querySelector('td-loader')).not.toBeNull();
    expect(el().querySelector('td-market-board')).toBeNull();
    expect(crumbs(el())).toEqual(['MARKET', '', '']);
    await serve(LIVE);
    expect(el().querySelector('td-loader')).toBeNull();
    expect(el().querySelector('td-market-board')).not.toBeNull();
  });

  it('renders the sections for a live race', async () => {
    const { el, serve } = await open('/market/Acme');
    await serve(LIVE);
    const page = el();
    expect([...page.querySelectorAll('td-market-board .heading')].map(text)).toEqual(['The race', 'Premier · 2 runners', 'Contenders · 2 runners']);
    expect(text(page.querySelector('.status'))).toContain('4 runners');
    expect(text(page.querySelector('.status'))).toContain('prices update every minute');
    expect(page.querySelector('td-market-row a')?.getAttribute('href')).toBe('/market/Acme/LIVE1/win');
    // The header every market page carries.
    expect(crumbs(page)).toEqual(['MARKET', 'Acme', 'Race LIVE1']);
    expect(page.querySelector('td-crumbs a.part')?.getAttribute('href')).toBe('/market');
    expect(page.querySelector('site-version-switch')).not.toBeNull();
    expect(page.querySelector('td-theme-picker')).not.toBeNull();
    expect(text(page.querySelector('a.home'))).toBe('← Home');
  });

  it('offers the not-joined toggle only when the API sent not-joined runners', async () => {
    const { el, serve, settle } = await open('/market/Acme');
    await serve(LIVE);
    expect(text(el().querySelector('td-market-board'))).not.toContain('Late Arrival');
    el().querySelector<HTMLButtonElement>('td-toggle.not-joined button')!.click();
    await settle();
    expect(text(el().querySelector('td-market-board'))).toContain('Late Arrival');

    TestBed.resetTestingModule();
    const again = await open('/market/Acme');
    await again.serve({ ...LIVE, '/api/races/LIVE1/markets': openMarkets([]) });
    expect(again.el().querySelector('td-toggle.not-joined')).toBeNull();
  });

  it('shows final prices and the next race when finished', async () => {
    const { el, serve } = await open('/market/Acme');
    await serve({
      '/api/organisations/Acme/races': marketRaces('Acme', [marketSummary('DONE', 'finished', -10 * HOUR), marketSummary('NEXT', 'pending', 3 * HOUR)]),
      '/api/races/DONE': marketRace('DONE', 'finished'),
      '/api/races/DONE/markets/history': marketHistory(),
    });
    const page = el();
    expect(text(page.querySelector('.status'))).toContain('race finished');
    expect(text(page.querySelector('td-market-row .chip .horse'))).toBe('Clop Clip Seven');
    expect(text(page.querySelector('.next'))).toContain('Race NEXT');
    expect(page.querySelector('.next td-countdown')).not.toBeNull();
  });

  it('keeps the board, with no loader, while a race that just finished loads its final prices', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const pending = open('/market/Acme');
      for (let i = 0; i < 20; i++) await vi.advanceTimersByTimeAsync(1);
      const { el, http, harness } = await pending;
      const flush = async (replies: Record<string, unknown>) => {
        for (let round = 0; round < 6; round++) {
          http.match((req) => req.url in replies).forEach((req) => req.flush(replies[req.request.url] as object));
          for (let i = 0; i < 5; i++) await vi.advanceTimersByTimeAsync(1);
          await harness.fixture.whenStable();
        }
      };
      await flush(LIVE);
      expect(el().querySelector('td-market-board')).not.toBeNull();
      await vi.advanceTimersByTimeAsync(60_000);
      await flush({ ...LIVE, '/api/races/LIVE1': marketRace('LIVE1', 'finished'), '/api/races/LIVE1/markets': { open: false } });
      expect(http.match('/api/races/LIVE1/markets/history').length).toBe(1);
      expect(el().querySelector('td-loader')).toBeNull();
      expect(el().querySelector('td-market-board')).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('says the market opens in mm:ss before it opens', async () => {
    const { el, serve } = await open('/market/Acme');
    await serve({ ...LIVE, '/api/races/LIVE1/markets': { open: false, opens_in_seconds: 300 } });
    const status = el().querySelector('td-market-status');
    expect(text(status)).toContain('MARKET OPENS IN');
    expect(status?.querySelector('td-countdown')?.getAttribute('aria-label')).toBe('00:05:00 left');
    expect(el().querySelector('td-market-board')).toBeNull();
  });

  it('says no price history for a finished race with none', async () => {
    const { el, serve } = await open('/market/Acme');
    await serve({
      '/api/organisations/Acme/races': marketRaces('Acme', [marketSummary('DONE', 'finished', -10 * HOUR)]),
      '/api/races/DONE': marketRace('DONE', 'finished'),
      '/api/races/DONE/markets/history': { history: [] },
    });
    expect(text(el().querySelector('td-market-status'))).toContain('No price history for this race');
  });

  it('shows a specific race by its code', async () => {
    const { el, serve } = await open('/market/Acme/OLD');
    await serve({ ...LIVE, '/api/races/OLD': marketRace('OLD', 'finished'), '/api/races/OLD/markets/history': marketHistory() });
    expect(crumbs(el())).toEqual(['MARKET', 'Acme', 'Race OLD']);
    expect(el().querySelector('td-market-row a')?.getAttribute('href')).toBe('/market/Acme/OLD/win');
  });

  it('unknown org renders td-not-found naming it', async () => {
    const { el, serve, settle, router } = await open('/market/Nope');
    await serve({ '/api/organisations/Nope/races': missing('ORG_NOT_FOUND') });
    const nf = el().querySelector('td-not-found');
    expect(text(nf?.querySelector('h2'))).toBe('Organisation not found');
    expect(text(nf?.querySelector('strong'))).toBe('Nope');
    expect(el().querySelector('td-loader')).toBeNull();
    const back = nf!.querySelector<HTMLButtonElement>('button')!;
    expect(text(back)).toBe('← All markets');
    back.click();
    await settle();
    expect(router().url).toBe('/market');
  });

  it('a code from another org redirects once to that org', async () => {
    const { el, serve, router } = await open('/market/Acme/XYZ');
    await serve({
      ...LIVE,
      '/api/races/XYZ': marketRace('XYZ', 'live', 'Quietco'),
      '/api/organisations/Quietco/races': marketRaces('Quietco', [marketSummary('XYZ', 'live', -HOUR)]),
      '/api/races/XYZ/markets': openMarkets(),
    });
    expect(router().url).toBe('/market/Quietco/XYZ');
    expect(crumbs(el())).toEqual(['MARKET', 'Quietco', 'Race XYZ']);
    expect(el().querySelector('td-market-board')).not.toBeNull();
  });

  it('a second mismatch shows not-found instead of redirecting again', async () => {
    const { el, serve, router, http } = await open('/market/Acme/XYZ');
    await serve({
      ...LIVE,
      '/api/races/XYZ': marketRace('XYZ', 'live', 'Quietco'),
      '/api/organisations/Quietco/races': marketRaces('Quietco', []),
    });
    expect(router().url).toBe('/market/Quietco/XYZ');
    expect(text(el().querySelector('td-not-found h2'))).toBe('Race not found');
    expect(text(el().querySelector('td-not-found strong'))).toBe('XYZ');
    http.expectNone('/api/organisations/Acme/races');
  });

  it('an unknown code renders td-not-found naming it', async () => {
    const { el, serve } = await open('/market/Acme/NOPE');
    await serve({ ...LIVE, '/api/races/NOPE': missing('RACE_NOT_FOUND') });
    expect(text(el().querySelector('td-not-found strong'))).toBe('NOPE');
  });

  it('a malformed org or code falls through to not-found', async () => {
    const { harness } = await open('/market/no-dashes');
    expect(harness.fixture.nativeElement.querySelector('site-not-found-page')).not.toBeNull();
    TestBed.resetTestingModule();
    const again = await open('/market/Acme/AB-12');
    expect(again.harness.fixture.nativeElement.querySelector('site-not-found-page')).not.toBeNull();
  });
});
