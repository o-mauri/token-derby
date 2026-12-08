import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { Trophy } from '@token-derby/shared';
import { Button, Crumbs, GoogleButton, Loader, ThemePicker, TrophyCabinet } from '@token-derby/ui';
import { Session } from '../session/session';
import { SiteVersionSwitch } from '../version/version-switch';
import { PaddockApi } from './paddock-api';

type Load = { status: 'loading' } | { status: 'error' } | { status: 'ready'; trophies: Trophy[] };

/** Your trophy room: season titles, race wins and division wins on their shelves. */
@Component({
  selector: 'site-trophies-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SiteVersionSwitch, RouterLink, Button, Crumbs, GoogleButton, Loader, ThemePicker, TrophyCabinet],
  host: { 'data-page': 'trophies' },
  templateUrl: './trophies.page.html',
  styleUrl: './trophies.page.scss',
})
export class TrophiesPage {
  protected readonly session = inject(Session);
  private readonly api = inject(PaddockApi);
  private readonly router = inject(Router);

  protected readonly load = signal<Load>({ status: 'loading' });
  private generation = 0;

  protected readonly name = computed(() => this.session.user()?.display_name ?? 'You');
  protected readonly signInHref = computed(() => `/api/auth/google/start?return_to=${encodeURIComponent(this.router.url)}`);
  protected readonly trophies = computed(() => { const l = this.load(); return l.status === 'ready' ? l.trophies : null; });

  constructor() {
    if (this.session.signedIn()) this.reload();
  }

  protected reload(): void {
    const gen = ++this.generation;
    this.load.set({ status: 'loading' });
    this.api.trophies().then((r) => { if (!Array.isArray(r.trophies)) throw new Error('bad trophies'); return r.trophies; }).then(
      (trophies) => { if (gen === this.generation) this.load.set({ status: 'ready', trophies }); },
      () => { if (gen === this.generation) this.load.set({ status: 'error' }); },
    );
  }
}
