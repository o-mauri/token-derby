import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterRenderEffect, computed, inject, input, linkedSignal, signal, viewChild } from '@angular/core';
import { toPrice } from '@token-derby/shared';
import { Marquee } from '../../horse-chip/marquee';
import { RESIZE_OBSERVER } from '../../layout/resize-observer';
import { NOW } from '../../race/countdown/countdown';
import type { PanelView } from '../models';
import { PriceChart } from '../price-chart/price-chart';

const pad = (n: number) => String(n).padStart(2, '0');
/** Rows shown before the list is measured, and whenever the panel has no set height to fill (stacked on a phone). */
export const MARKET_PANEL_ROWS = 5;
// Pixels of slack before a list's height reads as set by its container rather than by its rows.
const SLACK = 2;
const startLabel = (iso: string) => new Date(iso).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** The dashboard's MARKET panel body: as many To Win runners as fit, beside their price lines, or why there's no market. */
@Component({
  selector: 'td-market-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Marquee, PriceChart],
  templateUrl: './market-panel.html',
  styleUrl: './market-panel.scss',
})
export class MarketPanel {
  readonly view = input.required<PanelView>();

  private readonly now = inject(NOW);
  private readonly tick = signal(this.now());
  // When the market opens, fixed from each new view so the clock ticks down between polls.
  private readonly opensAt = linkedSignal(() => {
    const v = this.view();
    return v.kind === 'opens-in' ? this.now() + v.seconds * 1000 : null;
  });

  private readonly rowsEl = viewChild<ElementRef<HTMLElement>>('rows');
  // How many whole rows the list area holds.
  private readonly fit = signal(MARKET_PANEL_ROWS);

  protected readonly top = computed(() => {
    const v = this.view();
    if (v.kind !== 'live' && v.kind !== 'final') return [];
    // The mark takes the horse's line colour, which is its coat unless that clashed, so list and chart match.
    const lineColour = new Map(v.lines.map((l) => [l.horse.horse_id, l.colour]));
    return v.runners.slice(0, this.fit()).map((r, i) => ({
      id: r.horse.horse_id, place: i + 1, name: r.horse.name, price: toPrice(r.price).toFixed(2),
      silk: lineColour.get(r.horse.horse_id) ?? r.horse.colors.body,
    }));
  });
  // One line per row on show.
  protected readonly lines = computed(() => {
    const v = this.view();
    if (v.kind !== 'live' && v.kind !== 'final') return [];
    const shown = new Set(this.top().map((r) => r.id));
    return v.lines.filter((l) => shown.has(l.horse.horse_id));
  });
  protected readonly opensIn = computed(() => {
    const at = this.opensAt();
    if (at === null) return null;
    const s = Math.max(0, Math.ceil((at - this.tick()) / 1000));
    return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
  });
  protected readonly startsAt = computed(() => {
    const v = this.view();
    return v.kind === 'next' && v.startsAt ? startLabel(v.startsAt) : null;
  });

  constructor() {
    const id = setInterval(() => this.tick.set(this.now()), 1000);
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(() => clearInterval(id));

    const Observer = inject(RESIZE_OBSERVER);
    let ro: ResizeObserver | null = null;
    let observed: HTMLElement | undefined;
    let lastWidth = -1;
    // The list area comes and goes with the view: observe the current one, and re-measure whenever its rows change.
    afterRenderEffect(() => {
      const el = this.rowsEl()?.nativeElement;
      const shown = this.top().length;
      if (!Observer) return;
      ro ??= new Observer(([entry]) => {
        if (!entry || !observed) return;
        // A new width can switch between a set height and a content-sized one, so start again from the default.
        if (entry.contentRect.width !== lastWidth) { lastWidth = entry.contentRect.width; this.fit.set(MARKET_PANEL_ROWS); }
        this.measure(observed, entry.contentRect.height);
      });
      if (el !== observed) {
        if (observed) ro.unobserve(observed);
        observed = el;
        lastWidth = -1;
        if (el) ro.observe(el);
      } else if (el && shown) {
        this.measure(el, el.getBoundingClientRect().height);
      }
    });
    destroyRef.onDestroy(() => ro?.disconnect());
  }

  /** Fits whole rows into a list area whose height its container sets. Where the rows set the height
   *  instead (it matches them exactly), there's nothing to fill, so the count stays as it is. */
  private measure(el: HTMLElement, height: number): void {
    const rows = el.querySelectorAll<HTMLElement>('.runner');
    const rowH = rows[0]?.getBoundingClientRect().height ?? 0;
    if (rowH <= 0) return;
    if (Math.abs(height - rows.length * rowH) <= SLACK) return;
    this.fit.set(Math.max(1, Math.floor((height + SLACK) / rowH)));
  }
}
