import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { Countdown, Loader, MarketBoard, MarketStatus, NotFound, StatusChip, Toggle, countdownSeconds, type Crumb, type MarketRow } from '@token-derby/ui';
import { MarketData, startLabel } from './market-data';
import { MarketHeader } from './market-header';

/** /market/:org and /market/:org/:code — every market on one race, or why there are none to show. */
@Component({
  selector: 'site-market-board-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Countdown, Loader, MarketBoard, MarketHeader, MarketStatus, NotFound, StatusChip, Toggle],
  host: { 'data-page': 'market-board' },
  templateUrl: './board.page.html',
  styleUrl: './board.page.scss',
})
export class BoardPage {
  readonly org = input.required<string>();
  readonly code = input<string | undefined>(undefined);

  protected readonly data = inject(MarketData);
  private readonly router = inject(Router);

  // The org as the API spells it, falling back to the URL's until it answers.
  private readonly orgKey = computed(() => this.data.orgName() || this.data.org() || this.org());
  protected readonly crumbs = computed<Crumb[]>(() => {
    const market: Crumb = { label: 'MARKET', link: ['/market'], key: 'market' };
    if (this.data.notFound()) return [market];
    const org: Crumb = { label: this.data.orgName(), link: ['/market', this.orgKey()], key: 'org-name' };
    if (!this.data.loading() && this.data.state() !== 'board' && !this.data.race()) return [market, org];
    return [market, org, { label: this.data.race()?.name ?? '', key: 'race-name' }];
  });
  protected readonly status = computed(() => {
    const s = this.data.state();
    return s === 'board' ? null : s;
  });
  protected readonly rowLink = computed(() => {
    const base = ['/market', this.orgKey(), this.data.race()?.join_code ?? this.code() ?? ''];
    return (row: MarketRow) => [...base, row.id];
  });
  protected readonly runners = computed(() => this.data.race()?.horses.length ?? 0);
  protected readonly nextRace = computed(() => {
    const next = this.data.next();
    return next ? { name: next.name, when: startLabel(next.start_time), anchor: { atMs: Date.now(), timeLeftSeconds: countdownSeconds(next.start_time, new Date()) } } : null;
  });
  // The next race is worth a banner once this one is over, or when there's nothing else to show.
  protected readonly showNext = computed(() => {
    const s = this.data.state();
    return this.data.finished() || (s !== 'board' && (s.kind === 'no-races' || s.kind === 'no-history'));
  });
  protected readonly notFoundTitle = computed(() => {
    const nf = this.data.notFound();
    return nf && 'org' in nf ? 'Organisation not found' : 'Race not found';
  });
  protected readonly notFoundMessage = computed(() => {
    const nf = this.data.notFound();
    if (!nf) return [];
    return 'org' in nf ? ['No organisation named ', { strong: nf.org }, '.'] : ['No race with code ', { strong: nf.race }, '.'];
  });

  constructor() {
    effect(() => {
      const org = this.org();
      const code = this.code() ?? null;
      untracked(() => {
        this.data.org.set(org);
        this.data.code.set(code);
        this.data.market.set(null);
      });
    });
    // A race under the wrong org moves to the right one, keeping Back clear of the wrong URL.
    effect(() => {
      const target = this.data.redirect();
      if (!target) return;
      untracked(() => {
        this.data.follow(target);
        void this.router.navigate(['/market', target.org, target.code], { replaceUrl: true });
      });
    });
  }

  protected allMarkets(): void {
    void this.router.navigate(['/market']);
  }
}
