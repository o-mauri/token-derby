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
  const serve = async (replies: Record<string, unknown>) => {
    for (let round = 0; round < 8; round++) {
      const pending = http.match((req) => req.url in replies);
      if (!pending.length) break;
      for (const req of pending) req.flush(replies[req.request.url] as object);
      await settle();
    }
  };
  return { harness, settle, serve, el: () => harness.routeNativeElement as HTMLElement, router: () => TestBed.inject(Router) };
}

const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

const LIVE = {
  '/api/organisations/Acme/races': marketRaces('Acme', [marketSummary('LIVE1', 'live', -2 * HOUR)]),
  '/api/races/LIVE1': marketRace('LIVE1', 'live'),
  '/api/races/LIVE1/markets': openMarkets(),
  '/api/races/LIVE1/markets/history': marketHistory(),
};

describe('ChartPage', () => {
  it('shows the loader until the history arrives', async () => {
    const { el, serve } = await open('/market/Acme/LIVE1/win');
    expect(el().querySelector('td-loader')).not.toBeNull();
    await serve(LIVE);
    expect(el().querySelector('td-loader')).toBeNull();
  });

  it('renders td-price-chart and one td-market-runner-card per runner', async () => {
    const { el, serve } = await open('/market/Acme/LIVE1/win');
    await serve(LIVE);
    const page = el();
    expect(page.querySelector('td-price-chart')).not.toBeNull();
    expect(page.querySelectorAll('td-market-runner-card').length).toBe(4);
    expect(text(page.querySelector('.title'))).toContain('To Win');
    expect(text(page.querySelector('.group'))).toContain('The race');
    expect([...page.querySelectorAll('td-crumbs .part')].map(text)).toEqual(['MARKET', 'Acme', 'Race LIVE1', 'To Win']);
  });

  it('Back returns to the board URL', async () => {
    const { el, serve, settle, router } = await open('/market/Acme/LIVE1/win');
    await serve(LIVE);
    const back = el().querySelector<HTMLAnchorElement>('a.back')!;
    expect(back.getAttribute('href')).toBe('/market/Acme/LIVE1');
    back.click();
    await settle();
    expect(router().url).toBe('/market/Acme/LIVE1');
    expect(el().querySelector('td-market-board')).not.toBeNull();
  });

  it('an unknown market goes back to the board', async () => {
    const { serve, router } = await open('/market/Acme/LIVE1/nope');
    await serve(LIVE);
    expect(router().url).toBe('/market/Acme/LIVE1');
  });
});
