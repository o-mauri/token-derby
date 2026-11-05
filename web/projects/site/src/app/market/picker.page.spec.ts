import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { RESIZE_OBSERVER, apiErrors } from '@token-derby/ui';
import { routes } from '../app.routes';
import { MemoryStorage } from '../session/memory-storage';
import { SESSION_KEYS, SESSION_STORAGE } from '../session/session-storage';
import { sessionAuth } from '../session/session.interceptor';
import { marketRaces, marketSummary } from '../preview/market-fixture';

const HOUR = 3_600_000;
const tick = () => new Promise<void>((r) => setTimeout(r, 0));
const SIGNED_IN = { [SESSION_KEYS.token]: 'tok', [SESSION_KEYS.uid]: 'u1', [SESSION_KEYS.name]: 'Omar' };

async function open(seed: Record<string, string> = {}) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes, withComponentInputBinding()),
      provideHttpClient(withInterceptors([sessionAuth, apiErrors])),
      provideHttpClientTesting(),
      { provide: SESSION_STORAGE, useValue: new MemoryStorage(seed) },
      { provide: RESIZE_OBSERVER, useValue: null },
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl('/market');
  const http = TestBed.inject(HttpTestingController);
  const settle = async () => { for (let i = 0; i < 3; i++) { await tick(); await harness.fixture.whenStable(); } };
  await settle();
  const el = () => harness.routeNativeElement as HTMLElement;
  return { harness, http, settle, el, router: () => TestBed.inject(Router) };
}

const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

describe('PickerPage', () => {
  it('signed out: a Google sign-in back to the market, and a box that goes to the org you type', async () => {
    const { el, http, settle, router } = await open();
    http.expectNone('/api/organisations');
    expect(el().querySelector('td-google-button a')?.getAttribute('href')).toBe('/api/auth/google/start?return_to=%2Fmarket');
    expect(text(el())).toContain("hasn't joined");
    const box = el().querySelector<HTMLElement>('td-go-box')!;
    const input = box.querySelector('input')!;
    input.value = 'bad name!';
    input.dispatchEvent(new Event('input'));
    box.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
    expect(router().url).toBe('/market');
    input.value = 'acme';
    input.dispatchEvent(new Event('input'));
    box.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
    expect(router().url).toBe('/market/acme');
  });

  it('signed in: one row per org linking to its market, with LIVE or the next race', async () => {
    const { el, http, settle } = await open(SIGNED_IN);
    expect(el().querySelector('td-loader')).not.toBeNull();
    http.expectOne('/api/organisations').flush({ organisations: [{ org_id: '2', org_name: 'Beta' }, { org_id: '1', org_name: 'Acme' }] });
    await settle();
    expect(el().querySelector('td-loader')).not.toBeNull();
    http.expectOne('/api/organisations/Acme/races').flush(marketRaces('Acme', [marketSummary('LIVE1', 'live', -HOUR)]));
    http.expectOne('/api/organisations/Beta/races').flush(marketRaces('Beta', [marketSummary('NEXT', 'pending', 3 * HOUR)]));
    await settle();
    expect(el().querySelector('td-loader')).toBeNull();
    const rows = [...el().querySelectorAll<HTMLAnchorElement>('a.org')];
    expect(rows.map((r) => r.getAttribute('href'))).toEqual(['/market/Acme', '/market/Beta']);
    expect(text(rows[0])).toContain('LIVE');
    expect(text(rows[0])).toContain('Race LIVE1');
    expect(text(rows[1])).toContain('Next race');
    expect(el().querySelector('td-google-button')).toBeNull();
  });

  it("says so on an org's row when its races fail to load", async () => {
    const { el, http, settle } = await open(SIGNED_IN);
    http.expectOne('/api/organisations').flush({ organisations: [{ org_id: '1', org_name: 'Acme' }] });
    await settle();
    http.expectOne('/api/organisations/Acme/races').flush({ code: 'INTERNAL', message: 'x' }, { status: 500, statusText: 'Error' });
    await settle();
    const row = el().querySelector('a.org');
    expect(text(row)).toContain("Couldn't load races");
    expect(text(row)).not.toContain('No race scheduled');
  });

  it('carries the market header', async () => {
    const { el } = await open();
    expect([...el().querySelectorAll('td-crumbs .part')].map(text)).toEqual(['MARKET']);
    expect(el().querySelector('site-version-switch')).not.toBeNull();
    expect(el().querySelector('td-theme-picker')).not.toBeNull();
    expect(text(el().querySelector('a.home'))).toBe('← Home');
  });
});
