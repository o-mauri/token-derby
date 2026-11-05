import { TestBed } from '@angular/core/testing';
import { toPrice } from '@token-derby/shared';
import { RESIZE_OBSERVER } from '../../layout/resize-observer';
import { NOW } from '../../race/countdown/countdown';
import { RANKED, RANKED_LINES } from '../fixture';
import type { PanelView } from '../models';
import { MARKET_PANEL_ROWS, MarketPanel } from './market-panel';

const ROW_H = 30;
// The list area's laid-out height: set by its container, or (null) content-sized, exactly the rows on show.
let listHeight: number | null = null;
const heightOf = (rows: Element) => listHeight ?? rows.querySelectorAll('.runner').length * ROW_H;
let fire: ((height: number) => void) | null = null;
class FakeRO {
  constructor(private readonly cb: ResizeObserverCallback) {}
  observe(el: Element) {
    fire = (height) => { listHeight = height; this.cb([{ contentRect: { width: 300, height } } as ResizeObserverEntry], this as unknown as ResizeObserver); };
    this.cb([{ contentRect: { width: 300, height: heightOf(el) } } as ResizeObserverEntry], this as unknown as ResizeObserver);
  }
  unobserve() {} disconnect() {}
}

let now = 1_000_000;
async function render(view: PanelView, observer: typeof FakeRO | null = null) {
  TestBed.configureTestingModule({ providers: [{ provide: RESIZE_OBSERVER, useValue: observer }, { provide: NOW, useValue: () => now }] });
  const f = TestBed.createComponent(MarketPanel);
  f.componentRef.setInput('view', view);
  await f.whenStable();
  await f.whenStable();
  return { f, el: f.nativeElement as HTMLElement };
}
const text = (el: HTMLElement, sel: string) => el.querySelector(sel)?.textContent?.trim().replace(/\s+/g, ' ');
const names = (el: HTMLElement) => [...el.querySelectorAll('.top .horse')].map((n) => n.textContent?.trim());
const LIVE: PanelView = { kind: 'live', code: 'K7QX', runners: RANKED, lines: RANKED_LINES };

describe('MarketPanel', () => {
  beforeEach(() => {
    now = 1_000_000;
    listHeight = null;
    fire = null;
    const rect = Element.prototype.getBoundingClientRect;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      if (this.classList.contains('runner')) return { height: ROW_H } as DOMRect;
      return this.classList.contains('rows') ? ({ height: heightOf(this) } as DOMRect) : rect.call(this);
    });
  });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it('lists the runners in win order with their prices beside a chart without axes', async () => {
    const { el } = await render(LIVE);
    expect(names(el)).toEqual(['s2d2', 'death_to_tokens', 'Shadow Knight', 'Clop Clip Seven', 'Sunny J']);
    expect([...el.querySelectorAll('.top .price')].map((n) => n.textContent?.trim())).toEqual(RANKED.slice(0, 5).map((r) => toPrice(r.price).toFixed(2)));
    expect(el.querySelector('td-price-chart')).not.toBeNull();
    expect(el.querySelectorAll('td-price-chart .axis').length).toBe(0);
    expect(el.querySelector('.final')).toBeNull();
  });

  it("marks each row in its chart line's colour, and gold for the favourite's place", async () => {
    const { el } = await render(LIVE);
    expect([...el.querySelectorAll<HTMLElement>('.top .silk')].map((s) => s.style.background)).toEqual(RANKED_LINES.slice(0, 5).map((l) => l.colour));
    expect([...el.querySelectorAll('.runner')].map((r) => r.classList.contains('first'))).toEqual([true, false, false, false, false]);
  });

  it('shows as many whole rows as the list area holds, and a line for each', async () => {
    listHeight = 4 * ROW_H + 20;
    const { el } = await render(LIVE, FakeRO);
    expect(names(el)).toEqual(['s2d2', 'death_to_tokens', 'Shadow Knight', 'Clop Clip Seven']);
    expect([...el.querySelectorAll('td-price-chart .series')].map((s) => s.getAttribute('data-name')).sort()).toEqual([...names(el)].sort());
  });

  it('grows to every runner when the list area is tall enough, and shrinks again', async () => {
    listHeight = 20 * ROW_H;
    const { f, el } = await render(LIVE, FakeRO);
    expect(names(el)).toHaveLength(RANKED.length);
    fire!(2 * ROW_H + 5);
    await f.whenStable();
    expect(names(el)).toEqual(['s2d2', 'death_to_tokens']);
  });

  it(`caps the list at ${MARKET_PANEL_ROWS} when the rows set its height (stacked, nothing to fill)`, async () => {
    const { el } = await render(LIVE, FakeRO);
    expect(names(el)).toHaveLength(MARKET_PANEL_ROWS);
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
