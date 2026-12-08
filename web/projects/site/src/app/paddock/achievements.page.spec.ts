import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { GetAchievementsResponse } from '@token-derby/shared';
import { RESIZE_OBSERVER, apiErrors } from '@token-derby/ui';
import { routes } from '../app.routes';
import { MemoryStorage } from '../session/memory-storage';
import { provideSession } from '../session/session';
import { SESSION_KEYS, SESSION_STORAGE } from '../session/session-storage';
import { sessionAuth } from '../session/session.interceptor';

const tick = () => new Promise<void>((r) => setTimeout(r, 0));
const SIGNED_IN = { [SESSION_KEYS.token]: 'tok', [SESSION_KEYS.uid]: 'u1', [SESSION_KEYS.name]: 'Omar' };
const g = (id: string, last_at: string, count = 1) => ({ id, count, first_at: last_at, last_at }) as GetAchievementsResponse['grants'][number];
const DATA: GetAchievementsResponse = {
  grants: [g('wins-1', '2026-10-03T00:00:00Z'), g('wins-5', '2026-10-20T00:00:00Z'), g('wins-25', '2026-11-02T00:00:00Z'), g('stampede', '2026-11-17T00:00:00Z', 12)],
  secrets: [],
  progress: { races: 40, wins: 31, podiums: 20, tokens: 48_000_000, hats: 7 },
  hidden_secrets: 6,
};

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
  await harness.navigateByUrl('/paddock/achievements');
  const settle = async () => { for (let i = 0; i < 4; i++) { await tick(); await harness.fixture.whenStable(); } };
  await settle();
  const el = () => harness.routeNativeElement as HTMLElement;
  const http = TestBed.inject(HttpTestingController);
  const answer = async (data: GetAchievementsResponse = DATA) => { http.expectOne('/api/jockey/me/achievements').flush(data); await settle(); };
  const text = (sel: string) => el().querySelector(sel)?.textContent?.replace(/\s+/g, ' ').trim();
  return { el, http, settle, answer, text };
}

describe('Achievements page', () => {
  it('loader shows before data and is gone after', async () => {
    const p = await open();
    expect(p.el().querySelector('main.loading td-loader')).not.toBeNull();
    expect(p.el().querySelector('td-achievement-grid')).toBeNull();
    await p.answer();
    expect(p.el().querySelector('td-loader')).toBeNull();
    expect(p.el().querySelector('td-achievement-grid')).not.toBeNull();
  });

  it('puts Paddock in the breadcrumb, with a way back', async () => {
    const p = await open();
    await p.answer();
    expect([...p.el().querySelectorAll('td-crumbs .part')].map((x) => x.textContent?.trim())).toEqual(['Omar', 'Paddock', 'Achievements']);
    expect(p.el().querySelector('.actions a[href="/paddock"]')?.textContent?.trim()).toBe('← Paddock');
  });

  it('heads the page with the unlocked count, a progress bar and the hidden secrets', async () => {
    const p = await open();
    await p.answer();
    expect(p.text('.summary .count')).toBe('4 / 65 unlocked');
    expect(p.el().querySelector<HTMLElement>('.summary .bar i')!.style.width).toBe(`${(4 / 65) * 100}%`);
    expect(p.text('.summary .hidden')).toBe('6 secrets hidden');
  });

  it('families render 5 steps with earned/locked states', async () => {
    const p = await open();
    await p.answer();
    const ladders = [...p.el().querySelectorAll('td-achievement-grid.ladder')];
    expect(ladders).toHaveLength(5);
    const wins = [...ladders[1]!.querySelectorAll('.item')];
    expect(wins).toHaveLength(5);
    expect(wins.map((w) => w.classList.contains('locked'))).toEqual([false, false, false, true, true]);
    expect(wins[0]!.querySelector('.date')!.textContent!.trim()).toBe('3 Oct 2026');
    expect(wins[4]!.querySelector('.pct')!.textContent!.trim()).toBe('31%');
  });

  it('sections come in order', async () => {
    const p = await open();
    await p.answer();
    expect([...p.el().querySelectorAll('section h2')].map((h) => h.textContent?.trim())).toEqual(['Career', 'In-race', 'Race results', 'League', 'Secret']);
  });

  it('shows an error when the load fails, and Retry loads again', async () => {
    const p = await open();
    p.http.expectOne('/api/jockey/me/achievements').flush({ code: 'INTERNAL', message: 'x' }, { status: 500, statusText: 'Err' });
    await p.settle();
    expect(p.text('.failed')).toContain("Couldn't load your achievements.");
    p.el().querySelector<HTMLElement>('.failed button')!.click();
    await p.settle();
    await p.answer();
    expect(p.el().querySelector('.failed')).toBeNull();
  });

  it('shows the error when the response is malformed', async () => {
    const p = await open();
    p.http.expectOne('/api/jockey/me/achievements').flush({});
    await p.settle();
    expect(p.text('.failed')).toContain("Couldn't load your achievements.");
  });

  it('signed-out prompt', async () => {
    const p = await open({});
    expect(p.el().querySelector('td-google-button a')?.getAttribute('href')).toBe('/api/auth/google/start?return_to=%2Fpaddock%2Fachievements');
    p.http.expectNone('/api/jockey/me/achievements');
  });
});
