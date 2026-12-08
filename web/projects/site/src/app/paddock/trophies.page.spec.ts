import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { Trophy } from '@token-derby/shared';
import { RESIZE_OBSERVER, apiErrors } from '@token-derby/ui';
import { routes } from '../app.routes';
import { MemoryStorage } from '../session/memory-storage';
import { provideSession } from '../session/session';
import { SESSION_KEYS, SESSION_STORAGE } from '../session/session-storage';
import { sessionAuth } from '../session/session.interceptor';

const tick = () => new Promise<void>((r) => setTimeout(r, 0));
const SIGNED_IN = { [SESSION_KEYS.token]: 'tok', [SESSION_KEYS.uid]: 'u1', [SESSION_KEYS.name]: 'Omar' };
const T = (kind: Trophy['kind'], division: number | null, at: string): Trophy => ({
  kind, division, division_name: 'Premier', org_id: 'o1', org_name: 'Acme', season: 1, stable_horse_id: 'h1', horse_name: 'Gallopz', at,
});
const DATA: Trophy[] = [T('race', null, '2026-11-20T00:00:00Z'), T('division', 1, '2026-11-19T00:00:00Z'), T('season', 1, '2026-11-18T00:00:00Z')];

async function open(seed: Record<string, string> = SIGNED_IN) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes, withComponentInputBinding()),
      provideHttpClient(withInterceptors([sessionAuth, apiErrors])),
      provideHttpClientTesting(),
      provideSession(),
      { provide: SESSION_STORAGE, useValue: new MemoryStorage(seed) },
      { provide: RESIZE_OBSERVER, useValue: null },
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl('/paddock/trophies');
  const settle = async () => { for (let i = 0; i < 4; i++) { await tick(); await harness.fixture.whenStable(); } };
  await settle();
  const el = () => harness.routeNativeElement as HTMLElement;
  const http = TestBed.inject(HttpTestingController);
  const answer = async (trophies: Trophy[] = DATA) => { http.expectOne('/api/jockey/me/trophies').flush({ trophies }); await settle(); };
  const text = (sel: string) => el().querySelector(sel)?.textContent?.replace(/\s+/g, ' ').trim();
  return { el, http, settle, answer, text };
}

describe('Trophies page', () => {
  it('loader shows before data and is gone after', async () => {
    const p = await open();
    expect(p.el().querySelector('main.loading td-loader')).not.toBeNull();
    expect(p.el().querySelector('td-trophy-cabinet')).toBeNull();
    await p.answer();
    expect(p.el().querySelector('td-loader')).toBeNull();
    expect(p.el().querySelector('td-trophy-cabinet')).not.toBeNull();
  });

  it('renders the cabinet shelves', async () => {
    const p = await open();
    await p.answer();
    expect(p.el().querySelectorAll('td-trophy-cabinet td-trophy').length).toBe(3);
  });

  it('puts Paddock in the breadcrumb, with a way back', async () => {
    const p = await open();
    await p.answer();
    expect([...p.el().querySelectorAll('td-crumbs .part')].map((x) => x.textContent?.trim())).toEqual(['Omar', 'Paddock', 'Trophies']);
    expect(p.el().querySelector('.actions a[href="/paddock"]')?.textContent?.trim()).toBe('← Paddock');
  });

  it('shows the empty text in place of the cabinet', async () => {
    const p = await open();
    await p.answer([]);
    expect(p.text('main.empty')).toBe('No trophies yet. Win a league race!');
    expect(p.el().querySelector('td-trophy-cabinet')).toBeNull();
  });

  it('shows an error when the load fails, and Retry loads again', async () => {
    const p = await open();
    p.http.expectOne('/api/jockey/me/trophies').flush({ code: 'INTERNAL', message: 'x' }, { status: 500, statusText: 'Err' });
    await p.settle();
    expect(p.text('.failed')).toContain("Couldn't load your trophies.");
    p.el().querySelector<HTMLElement>('.failed button')!.click();
    await p.settle();
    await p.answer();
    expect(p.el().querySelector('.failed')).toBeNull();
  });

  it('shows the error when the response is malformed', async () => {
    const p = await open();
    p.http.expectOne('/api/jockey/me/trophies').flush({});
    await p.settle();
    expect(p.text('.failed')).toContain("Couldn't load your trophies.");
  });

  it('signed-out prompt', async () => {
    const p = await open({});
    expect(p.el().querySelector('td-google-button a')?.getAttribute('href')).toBe('/api/auth/google/start?return_to=%2Fpaddock%2Ftrophies');
    p.http.expectNone('/api/jockey/me/trophies');
  });
});
