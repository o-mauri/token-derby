import { ChangeDetectionStrategy, Component, booleanAttribute, computed, input } from '@angular/core';
import { toPrice } from '@token-derby/shared';
import { HorseFace } from '../../horse-face/horse-face';
import { Marquee } from '../../horse-chip/marquee';
import { ordinal } from '../../horse-chip/ordinal';
import { compactTokens } from '../../format/compact-tokens';
import type { MarketRunner } from '../models';

/** A runner under the price chart: face, name, jockey and place, tokens banked, and its YES and NO prices. */
@Component({
  selector: 'td-market-runner-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HorseFace, Marquee],
  host: { '[class.active]': 'active()', '[style.--line]': 'colour()' },
  templateUrl: './market-runner-card.html',
  styleUrl: './market-runner-card.scss',
})
export class MarketRunnerCard {
  readonly runner = input.required<MarketRunner>();
  // Its line colour on the chart, so the two can be matched up.
  readonly colour = input<string | null>(null);
  readonly division = input<string | null>(null);
  readonly active = input(false, { transform: booleanAttribute });

  protected readonly face = computed(() => ({ body: this.runner().horse.colors.body, mane: this.runner().horse.colors.mane }));
  protected readonly sub = computed(() => {
    const h = this.runner().horse;
    const where = !h.joined ? 'not joined' : h.rank != null ? `currently ${ordinal(h.rank)}` : null;
    return [h.jockey, where].filter((v): v is string => !!v).join(' · ');
  });
  protected readonly banked = computed(() => compactTokens(this.runner().horse.banked ?? 0));
  protected readonly yes = computed(() => toPrice(this.runner().price).toFixed(2));
  protected readonly no = computed(() => toPrice(1 - this.runner().price).toFixed(2));
}
