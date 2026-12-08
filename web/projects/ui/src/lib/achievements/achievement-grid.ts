import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';
import { AchievementBadge } from '../achievement-badge/achievement-badge';
import type { BadgeItem } from './models';

/** Achievement badges with their name, description, XP and date or progress underneath.
 *  As a ladder, the steps of one family sit in a line joined by connectors, gold up to the last earned. */
@Component({
  selector: 'td-achievement-grid',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AchievementBadge],
  host: { '[class.ladder]': 'ladder()' },
  template: `
    <ul class="items">
      @for (b of items(); track b.id; let first = $first) {
        <li class="item" [class.locked]="b.locked">
          @if (ladder() && !first) { <span class="conn" aria-hidden="true"></span> }
          <span class="coin">
            <td-achievement-badge [scene]="b.scene" [ring]="b.ring" [tier]="b.tier" [locked]="b.locked" size="var(--badge)" />
            @if (!b.locked && b.repeatable && b.count > 1) { <span class="count">×{{ b.count }}</span> }
          </span>
          <span class="name">{{ b.name }}</span>
          <span class="desc">{{ b.description }}</span>
          <span class="xp">{{ b.xpLabel }}</span>
          @if (b.dateLabel) {
            <span class="date">{{ b.dateLabel }}</span>
          } @else if (b.progressPct !== null) {
            <span class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" [attr.aria-valuenow]="b.progressPct"><i [style.width.%]="b.progressPct"></i></span>
            <span class="pct">{{ b.progressPct }}%</span>
          } @else if (b.note) {
            <span class="note">{{ b.note }}</span>
          }
        </li>
      }
    </ul>
  `,
  styleUrl: './achievement-grid.scss',
})
export class AchievementGrid {
  readonly items = input.required<readonly BadgeItem[]>();
  readonly ladder = input(false, { transform: booleanAttribute });
}
