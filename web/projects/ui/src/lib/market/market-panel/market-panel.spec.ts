import { TestBed } from '@angular/core/testing';
import { toPrice } from '@token-derby/shared';
import { RESIZE_OBSERVER } from '../../layout/resize-observer';
import { NOW } from '../../race/countdown/countdown';
import { TOP_LINES, TOP_THREE } from '../fixture';
import type { PanelView } from '../models';
import { MarketPanel } from './market-panel';

let now = 1_000_000;
async function render(view: PanelView) {
  TestBed.configureTestingModule({ providers: [{ provide: RESIZE_OBSERVER, useValue: null }, { provide: NOW, useValue: () => now }] });
  const f = TestBed.createComponent(MarketPanel);
  f.componentRef.setInput('view', view);
  await f.whenStable();
  return { f, el: f.nativeElement as HTMLElement };
}
const text = (el: HTMLElement, sel: string) => el.querySelector(sel)?.textContent?.trim().replace(/\s+/g, ' ');
const LIVE: PanelView = { kind: 'live', code: 'K7QX', top: TOP_THREE, lines: TOP_LINES };

describe('MarketPanel', () => {
  beforeEach(() => { now = 1_000_000; });
  afterEach(() => vi.useRealTimers());

  it('lists the top three with their prices beside a chart without axes', async () => {
    const { el } = await render(LIVE);
    expect([...el.querySelectorAll('.top .horse')].map((n) => n.textContent?.trim())).toEqual(['s2d2', 'death_to_tokens', 'Shadow Knight']);
    expect([...el.querySelectorAll('.top .price')].map((n) => n.textContent?.trim())).toEqual(TOP_THREE.map((r) => toPrice(r.price).toFixed(2)));
    expect(el.querySelector('td-price-chart')).not.toBeNull();
    expect(el.querySelectorAll('td-price-chart .axis').length).toBe(0);
    expect(el.querySelector('.final')).toBeNull();
  });

  it("marks each of the top three in its chart line's colour", async () => {
    const { el } = await render(LIVE);
    expect([...el.querySelectorAll<HTMLElement>('.top .silk')].map((s) => s.style.background)).toEqual(TOP_LINES.map((l) => l.colour));
  });

  it('says Final for a final view', async () => {
    const { el } = await render({ ...LIVE, kind: 'final' });
    expect(text(el, '.final')).toBe('Final');
  });

  it('counts down to the market opening as mm:ss', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const { f, el } = await render({ kind: 'opens-in', code: 'K7QX', seconds: 743 });
    expect(text(el, '.message')).toBe('Market opens in 12:23');
    now += 5_000;
    vi.advanceTimersByTime(5_000);
    await f.whenStable();
    expect(text(el, '.message')).toBe('Market opens in 12:18');
  });

  it('says there is no price history', async () => {
    expect(text((await render({ kind: 'no-history', code: 'K7QX' })).el, '.message')).toBe('No price history for this race');
  });

  it('says the market opens with the next race, and when that is', async () => {
    const { el } = await render({ kind: 'next', startsAt: '2026-11-06T09:00:00Z' });
    expect(text(el, '.message')).toBe('Market opens when the next race starts');
    expect(text(el, '.when')).toBe(new Date('2026-11-06T09:00:00Z').toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }));
  });

  it('says no race is scheduled when there is none', async () => {
    const { el } = await render({ kind: 'next', startsAt: null });
    expect(text(el, '.message')).toBe('No race scheduled');
    expect(el.querySelector('.when')).toBeNull();
  });
});
