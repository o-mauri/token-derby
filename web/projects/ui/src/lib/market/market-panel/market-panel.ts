import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { toPrice } from '@token-derby/shared';
import { Marquee } from '../../horse-chip/marquee';
import { NOW } from '../../race/countdown/countdown';
import type { PanelView } from '../models';
import { PriceChart } from '../price-chart/price-chart';

const pad = (n: number) => String(n).padStart(2, '0');
const startLabel = (iso: string) => new Date(iso).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** The dashboard's MARKET panel body: the To Win top three beside their price lines, or why there's no market. */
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

  protected readonly top = computed(() => {
    const v = this.view();
    if (v.kind !== 'live' && v.kind !== 'final') return [];
    // The mark takes the horse's line colour, which is its coat unless that clashed, so list and chart match.
    const lineColour = new Map(v.lines.map((l) => [l.horse.horse_id, l.colour]));
    return v.top.map((r, i) => ({
      id: r.horse.horse_id, place: i + 1, name: r.horse.name, price: toPrice(r.price).toFixed(2),
      silk: lineColour.get(r.horse.horse_id) ?? r.horse.colors.body,
    }));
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
    inject(DestroyRef).onDestroy(() => clearInterval(id));
  }
}
