import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button, Crumbs, ThemePicker, type Crumb } from '@token-derby/ui';
import { SiteVersionSwitch } from '../version/version-switch';

/** The header on every market page: crumbs from MARKET down, then the version switch, theme picker and Home. */
@Component({
  selector: 'site-market-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Crumbs, RouterLink, SiteVersionSwitch, ThemePicker],
  template: `
    <header class="top">
      <td-crumbs [parts]="parts()" />
      <span class="actions">
        <site-version-switch /><td-theme-picker compact />
        <a td-button size="sm" class="home" routerLink="/">← Home</a>
      </span>
    </header>
  `,
  styles: `
    .top { display: flex; justify-content: space-between; align-items: center; gap: var(--td-space-5); flex-wrap: wrap; }
    .actions { display: flex; align-items: center; flex-wrap: wrap; justify-content: flex-end; gap: var(--td-space-4); }
    .actions a { white-space: nowrap; }
    @media (width < 700px) { .actions { gap: var(--td-space-3); } }
  `,
})
export class MarketHeader {
  readonly parts = input.required<readonly Crumb[]>();
}
