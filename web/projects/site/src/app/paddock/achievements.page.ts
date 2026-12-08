import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AchievementGrid, Button, Crumbs, GoogleButton, Loader, ThemePicker } from '@token-derby/ui';
import { Session } from '../session/session';
import { SiteVersionSwitch } from '../version/version-switch';
import { PaddockApi } from './paddock-api';
import { achievementsModel, type AchievementsModel } from './achievements-model';

type Load = { status: 'loading' } | { status: 'error' } | { status: 'ready'; model: AchievementsModel };

/** Every achievement: family ladders and sections, earned ones dated, locked ones with progress. */
@Component({
  selector: 'site-achievements-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SiteVersionSwitch, RouterLink, AchievementGrid, Button, Crumbs, GoogleButton, Loader, ThemePicker],
  host: { 'data-page': 'achievements' },
  templateUrl: './achievements.page.html',
  styleUrl: './achievements.page.scss',
})
export class AchievementsPage {
  protected readonly session = inject(Session);
  private readonly api = inject(PaddockApi);
  private readonly router = inject(Router);

  protected readonly load = signal<Load>({ status: 'loading' });
  private generation = 0;

  protected readonly name = computed(() => this.session.user()?.display_name ?? 'You');
  protected readonly signInHref = computed(() => `/api/auth/google/start?return_to=${encodeURIComponent(this.router.url)}`);
  protected readonly model = computed(() => { const l = this.load(); return l.status === 'ready' ? l.model : null; });
  protected readonly pct = computed(() => { const m = this.model(); return m && m.total ? (m.unlocked / m.total) * 100 : 0; });

  constructor() {
    if (this.session.signedIn()) this.reload();
  }

  protected reload(): void {
    const gen = ++this.generation;
    this.load.set({ status: 'loading' });
    this.api.achievements().then(achievementsModel).then(
      (model) => { if (gen === this.generation) this.load.set({ status: 'ready', model }); },
      () => { if (gen === this.generation) this.load.set({ status: 'error' }); },
    );
  }
}
