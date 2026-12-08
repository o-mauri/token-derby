import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { AchievementBadge } from '../achievement-badge/achievement-badge';
import type { LatestItem } from './models';

/** The few achievements you earned most recently: badge, name, kind, date and ×N once a repeatable is earned twice. */
@Component({
  selector: 'td-achievements-latest',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AchievementBadge],
  template: `
    @if (items().length) {
      <ul class="list">
        @for (a of items(); track a.id) {
          <li class="row">
            <td-achievement-badge [scene]="a.scene" [ring]="a.ring" [tier]="a.tier" size="2.6rem" />
            <span class="text"><span class="name">{{ a.name }}</span><span class="kind">{{ a.kind }}</span></span>
            <span class="when">
              @if (a.repeatable && a.count > 1) { <span class="count">×{{ a.count }}</span> }
              <span class="date">{{ a.date }}</span>
            </span>
          </li>
        }
      </ul>
    } @else {
      <p class="empty">No achievements yet. Go race!</p>
    }
  `,
  styles: `
    :host { display: block; }
    .list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--td-space-2); }
    .row { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: var(--td-space-3); padding-bottom: var(--td-space-2); border-bottom: var(--td-line-thin) solid var(--td-border); }
    .text { display: grid; min-width: 0; }
    .name { font-size: var(--td-text-lg); line-height: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .kind { color: var(--td-text-muted); font-size: var(--td-text-sm); }
    .when { display: grid; justify-items: end; color: var(--td-highlight); font-size: var(--td-text-sm); line-height: 1.1; white-space: nowrap; }
    .count { color: var(--td-text); }
    .empty { margin: 0; color: var(--td-text-muted); text-align: center; }
  `,
})
export class AchievementsLatest {
  readonly items = input.required<readonly LatestItem[]>();
}
