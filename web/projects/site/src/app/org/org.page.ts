import { SiteVersionSwitch } from '../version/version-switch';
import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  type PanelView, Button, Crumbs, LeaguePanel, LivePanel, Loader, MarketPanel, NotFound, Page, Panel, RacesPanel, StatsPanel, ThemePicker,
} from '@token-derby/ui';
import { OrgData } from './org-data';
import { OrgOwner } from './settings/org-owner';
import { leaguePanelView, livePanelView, marketPanelView, racesPanelView, statsPanelView } from './org-view';

/** /org/:name — the org's dashboard: the live race, league, stats and recent races on one screen. */
@Component({
  selector: 'site-org-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SiteVersionSwitch, Button, Crumbs, LeaguePanel, LivePanel, Loader, MarketPanel, NotFound, Page, Panel, RacesPanel, StatsPanel, ThemePicker, RouterLink],
  host: { 'data-page': 'org' },
  templateUrl: './org.page.html',
  styleUrl: './org.page.scss',
})
export class OrgPage {
  protected readonly data = inject(OrgData);
  protected readonly owner = inject(OrgOwner);
  protected readonly router = inject(Router);

  private readonly races = computed(() => this.data.races()?.races ?? []);
  protected readonly orgName = computed(() => this.data.races()?.org_name ?? '');
  protected readonly live = computed(() => livePanelView(this.races(), this.data.liveRace(), Date.now()));
  protected readonly liveLink = computed(() => {
    const v = this.live();
    return v.kind === 'none' ? null : ['/race', v.code];
  });
  protected readonly league = computed(() => leaguePanelView(this.data.standings()));
  protected readonly stats = computed(() => statsPanelView(this.races()));
  protected readonly recent = computed(() => racesPanelView(this.races(), Date.now()));
  // Holds the last view while a different finished race's history is on its way.
  protected readonly market = linkedSignal<PanelView | null, PanelView>({
    source: () => marketPanelView(this.races(), this.data.market(), this.data.marketHistory(), this.data.marketHorses(), Date.now()),
    computation: (view, prev) => view ?? prev?.value ?? { kind: 'next', startsAt: null },
  });
  protected readonly marketLink = computed(() => {
    const v = this.market();
    return 'code' in v ? ['/market', this.orgName(), v.code] : ['/market', this.orgName()];
  });
  protected readonly notFoundMessage = computed(() => ['No organisation named ', { strong: this.data.name() ?? '' }, '.']);
}
