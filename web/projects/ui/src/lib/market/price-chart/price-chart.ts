import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, booleanAttribute, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { toPrice } from '@token-derby/shared';
import { RESIZE_OBSERVER } from '../../layout/resize-observer';
import type { ChartLine } from '../models';

/** A snapshot bucket (whole minutes since the epoch) as a 24-hour clock time. */
export const marketClockLabel = (bucket: number) => new Date(bucket * 60_000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

const H = 240;
const PAD_AXES = { l: 34, r: 12, t: 14, b: 26 };
const PAD_BARE = { l: 6, r: 6, t: 8, b: 8 };
const GRID = [0, 0.25, 0.5, 0.75, 1];
// Bare mode's y-range is the data's, widened by this fraction each side (and never narrower than MIN_SPAN).
const FIT_PAD = 0.12;
const MIN_SPAN = 0.02;

/** The price range to plot: 0..1 with axes, else the lines' own min..max with a little room, kept within 0..1. */
function priceRange(prices: number[], fit: boolean): { lo: number; hi: number } {
  if (!fit || !prices.length) return { lo: 0, hi: 1 };
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const mid = (min + max) / 2;
  const half = Math.max(max - min, MIN_SPAN) / 2 * (1 + 2 * FIT_PAD);
  const lo = Math.max(0, mid - half);
  const hi = Math.min(1, mid + half);
  return { lo, hi };
}

type Point = { x: number; y: number; bucket: number; price: number };
type Series = { id: string; name: string; colour: string; joined: boolean; pts: Point[]; attr: string };

/** Price history: a line per horse over the race, drawn only where a price was recorded. y runs 0 to 1 with axes;
 *  bare (no axes) it fits the lines' own range and drops the background, to sit directly on a panel.
 *  Hovering snaps a readout to the nearest recorded point; `highlight` picks a horse out from outside. */
@Component({
  selector: 'td-price-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.bare]': '!axes()' },
  templateUrl: './price-chart.html',
  styleUrl: './price-chart.scss',
})
export class PriceChart {
  readonly lines = input.required<ChartLine[]>();
  readonly axes = input(true, { transform: booleanAttribute });
  // A horse id to pick out, e.g. while its runner card is hovered.
  readonly highlight = input<string | null>(null);
  // The horse under the pointer, or null when it leaves.
  readonly hovered = output<string | null>();

  private readonly svg = viewChild<ElementRef<SVGSVGElement>>('svg');
  private readonly width = signal(600);
  protected readonly height = H;
  private readonly hover = signal<{ id: string; point: Point } | null>(null);

  protected readonly hasData = computed(() => this.lines().some((l) => l.points.length > 0));
  protected readonly geo = computed(() => {
    const pad = this.axes() ? PAD_AXES : PAD_BARE;
    const width = this.width();
    const plotW = width - pad.l - pad.r;
    const plotH = H - pad.t - pad.b;
    const buckets = this.lines().flatMap((l) => l.points.map((p) => p.bucket));
    const first = Math.min(...buckets);
    const last = Math.max(...buckets);
    const span = last - first;
    // The x domain is the whole history, so a late joiner's line starts partway across.
    const xOf = (bucket: number) => (span > 0 ? pad.l + ((bucket - first) / span) * plotW : pad.l);
    const { lo, hi } = priceRange(this.lines().flatMap((l) => l.points.map((p) => p.price)), !this.axes());
    const yOf = (price: number) => pad.t + (1 - (price - lo) / (hi - lo)) * plotH;
    const series: Series[] = this.lines().map((l) => {
      const pts = l.points.map((p) => ({ x: xOf(p.bucket), y: yOf(p.price), bucket: p.bucket, price: p.price }));
      return { id: l.horse.horse_id, name: l.horse.name, colour: l.colour, joined: l.horse.joined, pts, attr: pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') };
    });
    const mid = Math.round((first + last) / 2);
    return {
      width, pad, plotRight: width - pad.r, plotBottom: H - pad.b, series,
      grid: GRID.map((f) => pad.t + f * plotH),
      yLabels: [{ y: yOf(1), text: '1.00' }, { y: yOf(0.5), text: '0.50' }, { y: yOf(0), text: '0' }],
      xLabels: span > 0
        ? [{ x: xOf(first), text: marketClockLabel(first), anchor: 'start' }, { x: xOf(mid), text: marketClockLabel(mid), anchor: 'middle' }, { x: xOf(last), text: marketClockLabel(last), anchor: 'end' }]
        : [{ x: pad.l, text: marketClockLabel(first), anchor: 'start' }],
    };
  });

  protected readonly active = computed(() => this.hover()?.id ?? this.highlight());
  // Picked-out line drawn last, so it sits on top of the others.
  protected readonly ordered = computed(() => {
    const series = this.geo().series;
    const id = this.active();
    return id === null ? series : [...series.filter((s) => s.id !== id), ...series.filter((s) => s.id === id)];
  });
  // Under the pointer: the snapped point. Highlighted from outside: that horse's latest price.
  protected readonly readout = computed(() => {
    const id = this.active();
    const s = id === null ? undefined : this.geo().series.find((x) => x.id === id);
    const point = this.hover()?.point ?? s?.pts.at(-1);
    if (!s || !point) return null;
    const right = point.x > this.geo().width / 2;
    return {
      ...point, colour: s.colour, name: s.name, price: toPrice(point.price).toFixed(2), time: marketClockLabel(point.bucket),
      anchor: right ? 'end' : 'start', tx: point.x + (right ? -8 : 8), ty: Math.max(point.y - 10, 12),
    };
  });

  constructor() {
    let last: string | null = null;
    effect(() => {
      const id = this.hover()?.id ?? null;
      if (id === last) return;
      last = id;
      untracked(() => this.hovered.emit(id));
    });
    const Observer = inject(RESIZE_OBSERVER);
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const el = this.svg()?.nativeElement;
      if (!Observer || !el) return;
      const ro = new Observer(([entry]) => {
        const { width, height } = entry?.contentRect ?? { width: 0, height: 0 };
        if (width > 0 && height > 0) this.width.set(Math.max(H, Math.round((H * width) / height)));
      });
      ro.observe(el);
      destroyRef.onDestroy(() => ro.disconnect());
    });
  }

  protected move(e: PointerEvent | MouseEvent): void {
    const el = this.svg()?.nativeElement;
    const rect = el?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const x = ((e.clientX - rect.left) * this.geo().width) / rect.width;
    const y = ((e.clientY - rect.top) * H) / rect.height;
    let best: { id: string; point: Point } | null = null;
    let bestD = Infinity;
    for (const s of this.geo().series) {
      for (const p of s.pts) {
        const d = (p.x - x) ** 2 + (p.y - y) ** 2;
        if (d < bestD) { bestD = d; best = { id: s.id, point: p }; }
      }
    }
    this.hover.set(best);
  }

  protected leave(): void {
    this.hover.set(null);
  }
}
