import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { trophyTier, type Trophy } from '@token-derby/shared';
import { trophyKey, trophyLines, trophyTitle } from './shelf';
import { TrophyIcon, trophyScale } from './trophy';

/** How many trophies the paddock panel shows. */
export const LATEST_TROPHIES = 5;

/** The paddock's compact row of your newest trophies. Renders nothing when there are none. */
@Component({
  selector: 'td-trophies-latest',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TrophyIcon],
  template: `
    @if (items().length) {
      <ul class="row">
        @for (t of items(); track t.key) {
          <li><span class="sprite" role="img" [attr.aria-label]="t.label"><td-trophy [kind]="t.kind" [tier]="t.tier" [scale]="scale()" /></span></li>
        }
      </ul>
    }
  `,
  styles: `
    :host { display: block; }
    .row { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; align-items: flex-end; gap: var(--td-space-5); }
    li, .sprite { display: flex; }
  `,
})
export class TrophiesLatest {
  readonly trophies = input.required<readonly Trophy[]>();
  readonly scale = input(2, { transform: trophyScale });

  protected readonly items = computed(() =>
    [...this.trophies()].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, LATEST_TROPHIES).map((t) => ({
      key: trophyKey(t), kind: t.kind, tier: trophyTier(t.division), label: [trophyTitle(t), ...trophyLines(t)].join(', '),
    })));
}
