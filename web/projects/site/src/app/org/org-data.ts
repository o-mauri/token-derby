import { Injectable, computed, inject, linkedSignal, signal, untracked } from '@angular/core';
import type { GetMarketsResponse, ListOrgRacesResponse } from '@token-derby/shared';
import { ApiError, pollResource, type BoardHorse } from '@token-derby/ui';
import { MarketApi } from '../market/market-api';
import { RaceApi } from '../race/race-api';
import { OrgApi } from './org-api';
import { boardHorses, currentLive, marketRace, pollFailed, pollWaiting, historyComplete } from '../market/market-shared';

const QUICK_MS = 60_000;
const SLOW_MS = 10 * 60_000;
const SOON_MS = 60 * 60_000;

// Poll quickly while something is live or about to start, so the dashboard notices the next race.
function busy(res: ListOrgRacesResponse | undefined): boolean {
  const now = Date.now();
  return !!res?.races.some((r) => r.status === 'live' || (r.status === 'pending' && Date.parse(r.start_time) - now < SOON_MS));
}

/** One org's races, league standings and live race, shared by its dashboard and races page. Set `name` to start.
 *  Provided by OrgShell, so it (and its polling) ends when the visitor leaves the org's pages. */
@Injectable()
export class OrgData {
  readonly name = signal<string | null>(null);

  private readonly orgApi = inject(OrgApi);
  private readonly raceApi = inject(RaceApi);
  private readonly marketApi = inject(MarketApi);

  private readonly racesPoll = pollResource({
    params: () => this.name(),
    loader: (name: string) => this.orgApi.races(name),
    intervalMs: (res) => (busy(res) ? QUICK_MS : SLOW_MS),
  });
  private readonly standingsPoll = pollResource({
    params: () => this.name(),
    loader: (name: string) => this.orgApi.standings(name),
    intervalMs: SLOW_MS,
  });

  readonly races = this.racesPoll.value;
  readonly standings = computed(() => this.standingsPoll.value()?.standings ?? null);
  readonly standingsLoaded = computed(() => this.standingsPoll.value() !== undefined);
  readonly standingsFailed = computed(() => this.standingsPoll.error() !== undefined && !this.standingsLoaded());

  private readonly liveCode = computed(() => currentLive(this.races()?.races ?? [])?.join_code ?? null);
  private readonly livePoll = pollResource({
    params: () => this.liveCode(),
    loader: (code: string) => this.raceApi.race(code),
    intervalMs: QUICK_MS,
    until: (race) => race.status === 'finished',
  });
  /** The live race's full details, or null when there's none or it failed to load. */
  readonly liveRace = computed(() => {
    const race = this.livePoll.value();
    return race && race.join_code === this.liveCode() ? race : null;
  });

  // The MARKET panel's race: the live one, else the latest finished.
  private readonly marketRaceSummary = computed(() => marketRace(this.races()?.races ?? []));
  private readonly marketCode = computed(() => this.marketRaceSummary()?.join_code ?? null);
  private readonly marketLive = computed(() => this.liveCode() !== null);
  private readonly marketPoll = pollResource({
    params: () => this.liveCode(),
    loader: (code: string) => this.marketApi.markets(code),
    intervalMs: QUICK_MS,
  });
  // Polls on after the race ends until its final row lands (or the API's final window passes).
  private readonly historyPoll = pollResource({
    params: () => this.marketCode(),
    loader: (code: string) => this.marketApi.history(code),
    intervalMs: QUICK_MS,
    until: (res) => {
      const race = untracked(this.marketRaceSummary);
      return !!race && race.status !== 'live' && historyComplete(res.history, race, Date.now());
    },
  });
  private readonly finishedPoll = pollResource({
    params: () => (this.marketLive() ? null : this.marketCode()),
    loader: (code: string) => this.raceApi.race(code),
    intervalMs: QUICK_MS,
    until: () => true,
  });

  // The panel keeps its last prices and horses when the live race ends, until the finished race's data arrives.
  /** The panel race's last open market answer. */
  readonly market = linkedSignal<{ code: string | null; value: GetMarketsResponse | undefined }, GetMarketsResponse | undefined>({
    source: () => ({ code: this.marketCode(), value: this.marketPoll.value() }),
    computation: (src, prev) => {
      const kept = prev && prev.source.code === src.code ? prev.value : undefined;
      // A closed answer while the race still reads live would drop the last open prices; keep those instead.
      const closed = src.value && !src.value.open && src.value.opens_in_seconds === undefined;
      return (closed && kept) || src.value || kept;
    },
  });
  /** Every recorded snapshot of the panel race, or undefined until it answers. */
  readonly marketHistory = computed(() => this.historyPoll.value()?.history);
  /** The panel race's joined horses. */
  readonly marketHorses = linkedSignal<{ code: string | null; horses: BoardHorse[] }, BoardHorse[]>({
    source: () => ({ code: this.marketCode(), horses: boardHorses(this.marketLive() ? this.liveRace() : (this.finishedPoll.value() ?? null)) }),
    computation: (src, prev) => (src.horses.length || !prev || prev.source.code !== src.code ? src.horses : prev.value),
  });
  /** The panel's data failed with nothing loaded yet; a later failure keeps what's showing. */
  readonly marketFailed = computed(() => {
    return pollFailed(this.marketPoll) || pollFailed(this.historyPoll) || pollFailed(this.finishedPoll) || (this.marketLive() && pollFailed(this.livePoll));
  });
  private readonly marketWaiting = computed(() => {
    if (this.marketCode() === null) return false;
    return pollWaiting(this.historyPoll) || (this.marketLive() ? pollWaiting(this.marketPoll) : pollWaiting(this.finishedPoll));
  });
  // Waits for the panel's first answers only; races finishing or starting later never bring the loader back.
  private readonly marketSettled = linkedSignal<{ name: string | null; ready: boolean }, boolean>({
    source: () => ({ name: this.name(), ready: !this.loading() && !this.marketWaiting() }),
    computation: (src, prev) => src.ready || (prev?.source.name === src.name && prev.value),
  });

  readonly notFound = computed(() => {
    const e = this.racesPoll.error();
    return e instanceof ApiError && e.code === 'ORG_NOT_FOUND';
  });
  /** A failure with nothing loaded yet; once races have loaded, a later failure keeps showing them. */
  readonly racesFailed = computed(() => this.racesPoll.error() !== undefined && !this.notFound() && this.races() === undefined);
  readonly loading = computed(() => this.races() === undefined && this.racesPoll.error() === undefined);
  /** The dashboard waits for every panel's data — races, standings, any live race and the market — to answer once. */
  readonly dashboardLoading = computed(() => this.loading() || !this.marketSettled()
    || (!this.standingsLoaded() && this.standingsPoll.error() === undefined)
    || (this.liveCode() !== null && this.livePoll.value() === undefined && this.livePoll.error() === undefined));
}
