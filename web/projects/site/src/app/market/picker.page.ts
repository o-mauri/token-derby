import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ORG_NAME_PATTERN, type RaceSummary } from '@token-derby/shared';
import { GoBox, GoogleButton, Loader, pollResource, type Crumb } from '@token-derby/ui';
import { HomeApi, sortOrgs } from '../home/home-api';
import { OrgApi } from '../org/org-api';
import { Session } from '../session/session';
import { MarketHeader } from './market-header';
import { nextPendingRace, startLabel } from './market-data';

type PickerRow = { name: string; live: RaceSummary | null; next: RaceSummary | null; failed: boolean };

/** /market — your orgs' markets when signed in; otherwise a box to go to an org by name, and sign-in. */
@Component({
  selector: 'site-market-picker-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GoBox, GoogleButton, Loader, MarketHeader, RouterLink],
  providers: [HomeApi],
  host: { 'data-page': 'market-picker' },
  templateUrl: './picker.page.html',
  styleUrl: './picker.page.scss',
})
export class PickerPage {
  private readonly homeApi = inject(HomeApi);
  private readonly orgApi = inject(OrgApi);
  private readonly router = inject(Router);
  protected readonly session = inject(Session);

  protected readonly crumbs: Crumb[] = [{ label: 'MARKET', key: 'market' }];
  protected readonly orgPattern = ORG_NAME_PATTERN;
  protected readonly signInHref = '/api/auth/google/start?return_to=%2Fmarket';

  // Loaded once per visit: your orgs, then each one's races, all before the list shows.
  protected readonly orgs = pollResource({
    params: () => (this.session.signedIn() ? true : null),
    loader: () => this.loadRows(),
    intervalMs: 60_000,
    until: () => true,
  });
  protected readonly rows = computed(() => this.orgs.value() ?? []);
  protected readonly ready = computed(() => !this.session.signedIn() || this.orgs.value() !== undefined || this.orgs.error() !== undefined);
  protected readonly failed = computed(() => this.orgs.value() === undefined && this.orgs.error() !== undefined);

  protected when(race: RaceSummary): string {
    return startLabel(race.start_time);
  }

  protected goOrg(name: string): void {
    void this.router.navigate(['/market', name]);
  }

  private async loadRows(): Promise<PickerRow[]> {
    const { organisations } = await this.homeApi.myOrgs();
    return Promise.all(sortOrgs(organisations).map(async ({ name }): Promise<PickerRow> => {
      try {
        const { races } = await this.orgApi.races(name);
        return { name, live: races.find((r) => r.status === 'live') ?? null, next: nextPendingRace(races, Date.now()), failed: false };
      } catch {
        return { name, live: null, next: null, failed: true };
      }
    }));
  }
}
