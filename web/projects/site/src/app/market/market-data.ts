import { Injectable, computed, inject, linkedSignal, signal, untracked } from '@angular/core';
import { MARKET_OPEN_MIN, scoredOf, type ListOrgRacesResponse, type MarketSnapshot, type RaceSummary } from '@token-derby/shared';
import { ApiError, buildSections, pollResource, type BoardHorse, type MarketStatusState } from '@token-derby/ui';
import { OrgApi } from '../org/org-api';
import { RaceApi } from '../race/race-api';
import { SESSION_STORAGE } from '../session/session-storage';
import { MarketApi } from './market-api';

const MINUTE_MS = 60_000;
const SLOW_MS = 10 * MINUTE_MS;
const SOON_MS = 60 * MINUTE_MS;

/** Where the "Show not-joined" choice is remembered. */
export const NOT_JOINED_KEY = 'td_market_not_joined';

export type MarketNotFound = { org: string } | { race: string };
export type MarketState = MarketStatusState | 'board';

/** The soonest race still waiting to start, or null. */
export function nextPendingRace(races: readonly RaceSummary[], nowMs: number): RaceSummary | null {
  return races
    .filter((r) => r.status === 'pending' && Date.parse(r.start_time) > nowMs)
    .sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time))[0] ?? null;
}

/** The race a board shows: the one with `code`, else the live race, else the latest finished. */
export function chooseRace(races: readonly RaceSummary[], code: string | null): RaceSummary | null {
  if (code) return races.find((r) => r.join_code.toUpperCase() === code.toUpperCase()) ?? null;
  return races.find((r) => r.status === 'live')
    ?? races.filter((r) => r.status === 'finished').sort((a, b) => Date.parse(b.ended_at ?? b.end_time) - Date.parse(a.ended_at ?? a.end_time))[0]
    ?? null;
}

/** A race's start as "Thu 5 Nov, 09:00". */
export function startLabel(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

// Poll quickly while something is live or about to start, so the board moves on to the next race.
function busy(res: ListOrgRacesResponse | undefined): boolean {
  const now = Date.now();
  return !!res?.races.some((r) => r.status === 'live' || (r.status === 'pending' && Date.parse(r.start_time) - now < SOON_MS));
}

const isCode = (e: unknown, code: string) => e instanceof ApiError && e.code === code;

/** One org's market: which race to show, its prices and history. Set `org` (and `code` for a specific race) to start.
 *  Provided by MarketShell, so the board and its charts share it and polling ends when the visitor leaves. */
@Injectable()
export class MarketData {
  readonly org = signal<string | null>(null);
  readonly code = signal<string | null>(null);
  // The market whose chart is open; while live, its history is only fetched then.
  readonly market = signal<string | null>(null);

  private readonly orgApi = inject(OrgApi);
  private readonly raceApi = inject(RaceApi);
  private readonly marketApi = inject(MarketApi);
  private readonly storage = inject(SESSION_STORAGE);

  private readonly codeKey = computed(() => this.code()?.toUpperCase() ?? null);

  private readonly racesPoll = pollResource({
    params: () => this.org(),
    loader: (org: string) => this.orgApi.races(org),
    intervalMs: (res) => (busy(res) ? MINUTE_MS : SLOW_MS),
  });
  private readonly races = computed(() => this.racesPoll.value()?.races ?? null);
  private readonly orgMissing = computed(() => isCode(this.racesPoll.error(), 'ORG_NOT_FOUND'));

  // A code the org doesn't have: look the race up to find the org it belongs to.
  private readonly lookupCode = computed(() => {
    const code = this.codeKey();
    if (!code) return null;
    if (this.orgMissing()) return code;
    const races = this.races();
    return races && !races.some((r) => r.join_code.toUpperCase() === code) ? code : null;
  });
  private readonly lookupPoll = pollResource({
    params: () => this.lookupCode(),
    loader: (code: string) => this.raceApi.race(code),
    intervalMs: MINUTE_MS,
    until: () => true,
  });
  // The code followed to its org; another mismatch there is not-found, never another redirect.
  private readonly followed = signal<{ code: string; org: string } | null>(null);

  /** Where a race under the wrong org lives. The page calls `follow` and navigates there. */
  readonly redirect = computed(() => {
    const code = this.lookupCode();
    const race = this.lookupPoll.value();
    const f = this.followed();
    if (!code || !race?.organisation_name || (f?.code === code && f.org.toLowerCase() === this.org()?.toLowerCase())) return null;
    if (race.organisation_name.toLowerCase() === this.org()?.toLowerCase()) return null;
    return { org: race.organisation_name, code: race.join_code };
  });

  readonly notFound = computed<MarketNotFound | null>(() => {
    const code = this.code();
    if (code && this.lookupCode()) {
      if (isCode(this.lookupPoll.error(), 'RACE_NOT_FOUND')) return { race: code };
      return this.lookupPoll.value() && !this.redirect() ? { race: code } : null;
    }
    return !code && this.orgMissing() ? { org: this.org() ?? '' } : null;
  });

  private readonly pick = computed(() => {
    const races = this.races();
    return races ? chooseRace(races, this.codeKey()) : null;
  });
  private readonly pickCode = computed(() => this.pick()?.join_code ?? null);

  private readonly racePoll = pollResource({
    params: () => this.pickCode(),
    loader: (code: string) => this.raceApi.race(code),
    intervalMs: MINUTE_MS,
    until: (race) => race.status === 'finished',
  });
  /** The race on the board, or null until it loads. */
  readonly race = computed(() => {
    const race = this.racePoll.value();
    return race && race.join_code === this.pickCode() ? race : null;
  });

  private readonly marketsCode = computed(() => (this.race()?.status === 'live' ? this.pickCode() : null));
  private readonly marketsPoll = pollResource({
    params: () => this.marketsCode(),
    loader: (code: string) => this.marketApi.markets(code),
    intervalMs: MINUTE_MS,
  });

  /** Finished, or the market says it has closed (the race poll may not have caught up yet). */
  readonly finished = computed(() => {
    if (this.race()?.status === 'finished') return true;
    const m = this.marketsPoll.value();
    return !!m && !m.open && m.opens_in_seconds == null;
  });

  private readonly historyCode = computed(() => (this.race() && (this.finished() || this.market() !== null) ? this.pickCode() : null));
  private readonly historyPoll = pollResource({
    params: () => this.historyCode(),
    loader: (code: string) => this.marketApi.history(code),
    intervalMs: MINUTE_MS,
    until: () => untracked(this.finished),
  });
  /** Every recorded snapshot of the race, oldest first; null until loaded. */
  readonly history = computed(() => this.historyPoll.value()?.history ?? null);

  // The race's last open snapshot, kept after the markets poll stops so a finishing race's board stays up.
  private readonly lastLive = linkedSignal<{ code: string | null; snap: MarketSnapshot | null }, MarketSnapshot | null>({
    source: () => {
      const m = this.marketsPoll.value();
      return { code: this.pickCode(), snap: m?.open ? m.snapshot : null };
    },
    computation: (src, prev) => src.snap ?? (prev && prev.source.code === src.code ? prev.value : null),
  });

  // Final prices are the last recorded snapshot (the last live one until history answers); live ones are the latest poll.
  private readonly snapshot = computed<MarketSnapshot | null>(() => {
    if (this.finished()) {
      const history = this.history();
      return history ? (history.at(-1) ?? null) : this.lastLive();
    }
    return this.marketsPoll.value()?.open ? this.lastLive() : null;
  });

  // Scored, not raw tokens: the prices beside them are priced on scored tokens too.
  readonly horses = computed<BoardHorse[]>(() => {
    const race = this.race();
    if (!race) return [];
    const joined = race.horses.map((h): BoardHorse => ({
      horse_id: h.horse_id, name: h.name, colors: h.colors, division: h.division, jockey: h.user_name, banked: scoredOf(h), rank: h.rank, joined: true,
    }));
    const notJoined = (this.snapshot()?.not_joined ?? []).map((r): BoardHorse => ({ ...r, joined: false, banked: 0 }));
    return [...joined, ...notJoined];
  });

  readonly showNotJoined = signal(this.readToggle());
  /** True when the API sent not-joined runners, which it does only for org members. */
  readonly hasNotJoined = computed(() => (this.snapshot()?.not_joined.length ?? 0) > 0);
  readonly sections = computed(() => {
    const snap = this.snapshot();
    return snap ? buildSections(this.horses(), snap.prices, this.race()?.league_division_names, this.showNotJoined()) : [];
  });

  readonly orgName = computed(() => this.racesPoll.value()?.org_name ?? '');
  readonly next = computed(() => nextPendingRace(this.races() ?? [], Date.now()));
  /** Time left in a live race, anchored when the race last loaded. */
  readonly timeLeft = computed(() => {
    const race = this.race();
    return race?.status === 'live' ? { atMs: Date.now(), timeLeftSeconds: race.time_left_seconds } : null;
  });

  readonly state = computed<MarketState>(() => {
    const error = { kind: 'error' } as const;
    if (this.races() === null || this.lookupCode()) return error;
    if (!this.pick()) return { kind: 'no-races' };
    const race = this.race();
    if (!race) return error;
    if (this.finished()) {
      if (this.history() === null && !this.lastLive()) return error;
      return this.snapshot() ? 'board' : { kind: 'no-history', raceName: race.name };
    }
    if (race.status === 'pending') {
      const opensAt = Date.parse(race.start_time) + MARKET_OPEN_MIN * MINUTE_MS;
      return { kind: 'not-open', raceName: race.name, anchor: { atMs: Date.now(), timeLeftSeconds: Math.max(0, Math.round((opensAt - Date.now()) / 1000)) } };
    }
    const m = this.marketsPoll.value();
    if (!m) return error;
    if (!m.open) return { kind: 'not-open', raceName: race.name, anchor: { atMs: Date.now(), timeLeftSeconds: m.opens_in_seconds ?? 0 } };
    return 'board';
  });

  /** Waiting on a first answer for anything the current view needs. A failure counts as an answer. */
  readonly loading = computed(() => {
    const waiting = (p: { value: () => unknown; error: () => unknown }) => p.value() === undefined && p.error() === undefined;
    if (this.org() === null) return true;
    if (this.notFound()) return false;
    if (this.lookupCode()) return this.lookupPoll.error() === undefined;
    if (waiting(this.racesPoll)) return true;
    if (!this.pick()) return false;
    if (waiting(this.racePoll) || (this.racePoll.value() && !this.race())) return true;
    if (this.finished()) return waiting(this.historyPoll) && !this.lastLive();
    return this.race()?.status === 'live' && waiting(this.marketsPoll);
  });

  /** The chart needs the history as well as the board. */
  readonly chartLoading = computed(() => this.loading() || (this.state() === 'board' && this.history() === null && this.historyPoll.error() === undefined));

  /** Switches to the org a mismatched race belongs to, once; the page then updates the URL. */
  follow(target: { org: string; code: string }): void {
    this.followed.set({ code: target.code.toUpperCase(), org: target.org });
    this.org.set(target.org);
  }

  setShowNotJoined(show: boolean): void {
    this.showNotJoined.set(show);
    try {
      if (show) this.storage?.setItem(NOT_JOINED_KEY, '1');
      else this.storage?.removeItem(NOT_JOINED_KEY);
    } catch {
      // Storage can be blocked; the choice still holds for this visit.
    }
  }

  private readToggle(): boolean {
    try {
      return this.storage?.getItem(NOT_JOINED_KEY) === '1';
    } catch {
      return false;
    }
  }
}
