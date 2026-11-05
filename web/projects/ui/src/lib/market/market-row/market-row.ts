import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { toPrice } from '@token-derby/shared';
import type { MarketRow } from '../models';

/** One market on the board: its name and field size, then a chip per runner (coat colour, name, price).
 *  Chips wrap inside the row; long shots are dimmed. A real link when given one. */
@Component({
  selector: 'td-market-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, NgTemplateOutlet],
  templateUrl: './market-row.html',
  styleUrl: './market-row.scss',
})
export class MarketRowView {
  readonly row = input.required<MarketRow>();
  readonly link = input<readonly unknown[] | null>(null);

  protected readonly chips = computed(() => this.row().runners.map((r) => ({
    id: r.horse.horse_id, name: r.horse.name, silk: r.horse.colors.body,
    price: toPrice(r.price).toFixed(2), lead: r.lead, joined: r.horse.joined,
  })));
}
