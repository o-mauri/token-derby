import { TestBed } from '@angular/core/testing';
import { toPrice } from '@token-derby/shared';
import { RESIZE_OBSERVER } from '../../layout/resize-observer';
import { HISTORY, WIN_LINES, WIN_ROW } from '../fixture';
import { chartLines } from '../logic';
import type { ChartLine } from '../models';
import { PriceChart, marketClockLabel } from './price-chart';

class FakeRO {
  constructor(private readonly cb: ResizeObserverCallback) {}
  observe() {} disconnect() {}
}

async function render(lines: ChartLine[], axes = true) {
  TestBed.configureTestingModule({ providers: [{ provide: RESIZE_OBSERVER, useValue: FakeRO }] });
  const f = TestBed.createComponent(PriceChart);
  f.componentRef.setInput('lines', lines);
  f.componentRef.setInput('axes', axes);
  await f.whenStable();
  return { f, el: f.nativeElement as HTMLElement };
}
const firstX = (poly: Element) => Number(poly.getAttribute('points')!.split(' ')[0]!.split(',')[0]);

describe('PriceChart', () => {
  it('draws one line per horse in its colour', async () => {
    const { el } = await render(WIN_LINES);
    const polys = [...el.querySelectorAll('polyline.line')];
    expect(polys.length).toBe(WIN_LINES.length);
    expect(polys.map((p) => p.getAttribute('stroke'))).toEqual(WIN_LINES.map((l) => l.colour));
  });

  it('labels the price axis 0 to 1 and the time at the start, middle and end', async () => {
    const { el } = await render(WIN_LINES);
    expect([...el.querySelectorAll('.axis.y')].map((t) => t.textContent?.trim())).toEqual(['1.00', '0.50', '0']);
    const first = HISTORY[0]!.bucket;
    const last = HISTORY.at(-1)!.bucket;
    expect([...el.querySelectorAll('.axis.x')].map((t) => t.textContent?.trim())).toEqual([
      marketClockLabel(first), marketClockLabel(Math.round((first + last) / 2)), marketClockLabel(last),
    ]);
  });

  it('draws no labels without axes', async () => {
    const { el } = await render(WIN_LINES, false);
    expect(el.querySelectorAll('.axis').length).toBe(0);
    expect(el.querySelectorAll('polyline.line').length).toBe(WIN_LINES.length);
  });

  it('fits the y-range to the lines without axes, so they use the height', async () => {
    const ys = (el: HTMLElement) => [...el.querySelectorAll('polyline.line')].flatMap((p) => p.getAttribute('points')!.split(' ').map((xy) => Number(xy.split(',')[1])));
    const bare = ys((await render(WIN_LINES, false)).el);
    // Plot area 8..232: the highest and lowest prices land near its top and bottom.
    expect(Math.min(...bare)).toBeLessThan(40);
    expect(Math.max(...bare)).toBeGreaterThan(200);
  });

  it('keeps the 0 to 1 range with axes', async () => {
    const { el } = await render([{ ...WIN_LINES[0]!, points: [{ bucket: 1, price: 0.25 }, { bucket: 2, price: 0.75 }] }]);
    // Plot area 14..214: 0.75 sits a quarter down, 0.25 three quarters down.
    expect(el.querySelector('polyline.line')!.getAttribute('points')).toMatch(/,164\.0 .*,64\.0$/);
  });

  it("starts a late joiner's line partway across", async () => {
    const { el } = await render(WIN_LINES);
    const lineOf = (name: string) => el.querySelector(`.series[data-name="${name}"] polyline.line`)!;
    expect(firstX(lineOf('oh, claude!'))).toBeGreaterThan(firstX(lineOf('s2d2')) + 100);
  });

  it('snaps the hover readout to the nearest recorded point', async () => {
    const { f, el } = await render(WIN_LINES);
    const svg = el.querySelector('svg')!;
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 600, height: 240, right: 600, bottom: 240, x: 0, y: 0, toJSON: () => ({}) });
    const s2d2 = WIN_LINES.find((l) => l.horse.name === 's2d2')!;
    const [x, y] = el.querySelector('.series[data-name="s2d2"] polyline.line')!.getAttribute('points')!.split(' ').at(-1)!.split(',').map(Number);
    svg.dispatchEvent(new MouseEvent('pointermove', { clientX: x! - 3, clientY: y! + 2, bubbles: true }));
    await f.whenStable();
    expect(el.querySelector('.readout .who')?.textContent?.trim()).toBe('s2d2');
    expect(el.querySelector('.readout .price')?.textContent?.trim()).toBe(toPrice(s2d2.points.at(-1)!.price).toFixed(2));
    expect(Number(el.querySelector('circle.marker')!.getAttribute('cx'))).toBeCloseTo(x!, 0);
    expect(el.querySelector('.series[data-name="s2d2"]')!.classList.contains('active')).toBe(true);

    svg.dispatchEvent(new MouseEvent('pointerleave'));
    await f.whenStable();
    expect(el.querySelector('.readout')).toBeNull();
  });

  it('picks out the highlighted horse when told to', async () => {
    const { f, el } = await render(WIN_LINES);
    f.componentRef.setInput('highlight', 'h2');
    await f.whenStable();
    expect(el.querySelector('.series[data-name="death_to_tokens"]')!.classList.contains('active')).toBe(true);
    expect(el.querySelector('.series[data-name="s2d2"]')!.classList.contains('muted')).toBe(true);
  });

  it('marks each horse with a dot at its latest point, so a one-snapshot history is visible', async () => {
    const lines = chartLines(HISTORY.slice(0, 1), WIN_ROW.runners, 'win');
    const { el } = await render(lines);
    // oh, claude! joins later, so it has no point yet and no mark; every other horse has one.
    const priced = lines.filter((l) => l.points.length > 0);
    expect(priced.length).toBe(lines.length - 1);
    expect(el.querySelectorAll('circle.end').length).toBe(priced.length);
    for (const l of priced) {
      const s = el.querySelector(`.series[data-name="${l.horse.name}"]`)!;
      const dot = s.querySelector('circle.end')!;
      expect(dot).not.toBeNull();
      expect(dot.getAttribute('fill')).toBe(s.querySelector('polyline.line')!.getAttribute('stroke'));
    }
  });

  it('says so when there is no recorded point', async () => {
    const { el } = await render(WIN_LINES.map((l) => ({ ...l, points: [] })));
    expect(el.querySelector('.empty')?.textContent?.trim()).toBe('No price history yet');
    expect(el.querySelector('svg')).toBeNull();
  });
});
