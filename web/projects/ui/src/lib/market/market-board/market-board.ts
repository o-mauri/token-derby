import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { MarketRow, MarketSection } from '../models';
import { MarketRowView } from '../market-row/market-row';

/** The full board: each section's heading (with its field size for a division) above its market rows. */
@Component({
  selector: 'td-market-board',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MarketRowView],
  templateUrl: './market-board.html',
  styleUrl: './market-board.scss',
})
export class MarketBoard {
  readonly sections = input.required<MarketSection[]>();
  readonly rowLink = input.required<(row: MarketRow) => readonly unknown[]>();
}
