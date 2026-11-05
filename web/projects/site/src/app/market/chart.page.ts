import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Button, Loader, MarketRunnerCard, PriceChart, findRow, marketChartLines, type Crumb, type MarketRunner } from '@token-derby/ui';
import { MarketData } from './market-data';
import { MarketHeader } from './market-header';

/** /market/:org/:code/:market — one market's prices over the race, and a card per runner. */
@Component({
  selector: 'site-market-chart-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Loader, MarketHeader, MarketRunnerCard, PriceChart, RouterLink],
  host: { 'data-page': 'market-chart' },
  templateUrl: './chart.page.html',
  styleUrl: './chart.page.scss',
})
export class ChartPage {
  readonly org = input.required<string>();
  readonly code = input.required<string>();
  readonly market = input.required<string>();

  protected readonly data = inject(MarketData);
  private readonly router = inject(Router);

  protected readonly row = computed(() => findRow(this.data.sections(), this.market()));
  protected readonly group = computed(() => this.data.sections().find((s) => s.rows.some((r) => r.id === this.market()))?.heading ?? '');
  protected readonly lines = computed(() => {
    const row = this.row();
    return row ? marketChartLines(this.data.history() ?? [], row.runners, row.market) : [];
  });
  private readonly colours = computed(() => new Map(this.lines().map((l) => [l.horse.horse_id, l.colour])));
  // The horse picked out on the chart, from hovering its line or its card.
  protected readonly hovered = signal<string | null>(null);

  protected readonly boardLink = computed(() => ['/market', this.data.orgName() || this.org(), this.data.race()?.join_code ?? this.code()]);
  protected readonly crumbs = computed<Crumb[]>(() => [
    { label: 'MARKET', link: ['/market'], key: 'market' },
    { label: this.data.orgName(), link: ['/market', this.data.orgName() || this.org()], key: 'org-name' },
    { label: this.data.race()?.name ?? '', link: this.boardLink(), key: 'race-name' },
    { label: this.row()?.name ?? '', key: 'market-name' },
  ]);

  constructor() {
    effect(() => {
      const [org, code, market] = [this.org(), this.code(), this.market()];
      untracked(() => {
        this.data.org.set(org);
        this.data.code.set(code);
        this.data.market.set(market);
      });
    });
    // A market this race doesn't have, no board to chart, or a race under the wrong org: the board deals with it.
    effect(() => {
      if (!this.data.redirect() && (this.data.chartLoading() || this.row())) return;
      untracked(() => void this.router.navigate(['/market', this.org(), this.code()], { replaceUrl: true }));
    });
  }

  protected colour(runner: MarketRunner): string | null {
    return this.colours().get(runner.horse.horse_id) ?? null;
  }

  // Overall markets name each runner's division; a division's own market doesn't need to.
  protected division(runner: MarketRunner): string | null {
    const d = runner.horse.division;
    if (this.row()?.division != null || d == null) return null;
    return this.data.race()?.league_division_names?.[d - 1] ?? `Division ${d}`;
  }
}
