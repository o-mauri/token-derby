import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Countdown } from '../../race/countdown/countdown';
import type { CountdownAnchor } from '../../race/logic/time';

/** The board's states that have no prices to show. */
export type MarketStatusState =
  | { kind: 'not-open'; raceName: string; anchor: CountdownAnchor }
  | { kind: 'no-history'; raceName: string }
  | { kind: 'no-races' }
  | { kind: 'error' };

/** A centred message in place of the board: not open yet (with a countdown), no history, no races, or a load error. */
@Component({
  selector: 'td-market-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Countdown],
  host: { '[attr.role]': "state().kind === 'error' ? 'alert' : 'status'" },
  templateUrl: './market-status.html',
  styleUrl: './market-status.scss',
})
export class MarketStatus {
  readonly state = input.required<MarketStatusState>();

  protected readonly anchor = computed(() => {
    const s = this.state();
    return s.kind === 'not-open' ? s.anchor : null;
  });
}
