import { TestBed } from '@angular/core/testing';
import type { GetMarketHistoryResponse, GetMarketsResponse, GetRaceResponse, ListOrgRacesResponse } from '@token-derby/shared';
import { ApiError } from '@token-derby/ui';
import { OrgApi } from '../org/org-api';
import { RaceApi } from '../race/race-api';
import { MemoryStorage } from '../session/memory-storage';
import { SESSION_STORAGE } from '../session/session-storage';
import { MARKET_PRICES, marketHistory, marketRace, marketRaces, marketSnapshot, marketSummary, openMarkets } from '../preview/market-fixture';
import { MarketApi } from './market-api';
import { MarketData, NOT_JOINED_KEY, chooseRace, nextPendingRace } from './market-data';

const HOUR = 3_600_000;

class Fakes {
  races: (org: string) => Promise<ListOrgRacesResponse> = () => Promise.resolve(marketRaces('Acme', [marketSummary('LIVE1', 'live', -HOUR)]));
  race: (code: string) => Promise<GetRaceResponse> = (code) => Promise.resolve(marketRace(code, 'live'));
  markets: () => Promise<GetMarketsResponse> = () => Promise.resolve(openMarkets());
  history: () => Promise<GetMarketHistoryResponse> = () => Promise.resolve(marketHistory());
  calls = { races: 0, race: 0, markets: 0, history: 0 };
}

async function setup(prime: (f: Fakes) => void = () => undefined, storage = new MemoryStorage(), code: string | null = null) {
  const f = new Fakes();
  prime(f);
  TestBed.configureTestingModule({
    providers: [
      MarketData,
      { provide: OrgApi, useValue: { races: (o: string) => { f.calls.races++; return f.races(o); } } },
      { provide: RaceApi, useValue: { race: (c: string) => { f.calls.race++; return f.race(c); } } },
      { provide: MarketApi, useValue: { markets: () => { f.calls.markets++; return f.markets(); }, history: () => { f.calls.history++; return f.history(); } } },
      { provide: SESSION_STORAGE, useValue: storage },
    ],
  });
  const data = TestBed.inject(MarketData);
  data.org.set('Acme');
  data.code.set(code);
  const settle = async (ms = 0) => { TestBed.tick(); await vi.advanceTimersByTimeAsync(ms); TestBed.tick(); };
  for (let i = 0; i < 5; i++) await settle(1);
  return { data, f, settle, storage };
}

describe('nextPendingRace and chooseRace', () => {
  const now = Date.now();
  const races = [
    marketSummary('OLD', 'finished', -48 * HOUR, { ended_at: new Date(now - 40 * HOUR).toISOString() }),
    marketSummary('NEWER', 'finished', -24 * HOUR, { ended_at: new Date(now - 16 * HOUR).toISOString() }),
    marketSummary('LATER', 'pending', 48 * HOUR),
    marketSummary('SOON', 'pending', 2 * HOUR),
  ];

  it('picks the soonest pending race still to start', () => {
    expect(nextPendingRace(races, now)?.join_code).toBe('SOON');
    expect(nextPendingRace([marketSummary('GONE', 'pending', -HOUR)], now)).toBeNull();
  });

  it('chooses the live race, else the latest finished, else the race with the given code', () => {
    expect(chooseRace(races, null)?.join_code).toBe('NEWER');
    expect(chooseRace([...races, marketSummary('NOW', 'live', -HOUR)], null)?.join_code).toBe('NOW');
    expect(chooseRace(races, 'old')?.join_code).toBe('OLD');
    expect(chooseRace([marketSummary('SOON', 'pending', HOUR)], null)).toBeNull();
  });
});

// A race that goes from live to finished on the next minute's poll, with its history answered by hand.
async function finishing() {
  const s = await setup();
  // The board on screen reads the live prices, as the page does.
  expect(s.data.sections().length).toBeGreaterThan(0);
  let answer!: { resolve: (v: GetMarketHistoryResponse) => void; reject: (e: unknown) => void };
  s.f.race = (c) => Promise.resolve(marketRace(c, 'finished'));
  s.f.markets = () => Promise.resolve({ open: false });
  s.f.history = () => new Promise((resolve, reject) => (answer = { resolve, reject }));
  await s.settle(60_000);
  for (let i = 0; i < 3; i++) await s.settle(1);
  const leader = () => s.data.sections()[0]!.rows[0]!.runners[0]!.horse.horse_id;
  return { ...s, leader, answer: () => answer };
}

describe('MarketData when a live race finishes', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
  afterEach(() => vi.useRealTimers());

  it('keeps the live board, without loading, while the final history is pending', async () => {
    const { data, leader } = await finishing();
    expect(data.finished()).toBe(true);
    expect(data.loading()).toBe(false);
    expect(data.state()).toBe('board');
    expect(leader()).toBe('h1');
  });

  it('switches to the final prices when the history arrives', async () => {
    const { data, leader, answer, settle } = await finishing();
    const final = MARKET_PRICES.map((p) => (p.horse_id === 'h3' ? { ...p, win: 0.9 } : p.joined ? { ...p, win: 0.03 } : p));
    answer().resolve({ history: [...marketHistory().history, marketSnapshot(Math.floor(Date.now() / 60_000), final, [])] });
    await settle(1);
    expect(data.state()).toBe('board');
    expect(leader()).toBe('h3');
  });

  it('keeps the last live prices when the history that arrives ends before them', async () => {
    const { data, leader, answer, settle } = await finishing();
    answer().resolve(marketHistory());
    await settle(1);
    expect(data.history()?.length).toBe(3);
    expect(data.state()).toBe('board');
    expect(leader()).toBe('h1');
  });

  it('keeps the board when the final history fails', async () => {
    const { data, leader, answer, settle } = await finishing();
    answer().reject(new ApiError('NETWORK_ERROR', 'down', 0));
    await settle(1);
    expect(data.loading()).toBe(false);
    expect(data.state()).toBe('board');
    expect(leader()).toBe('h1');
  });
});

describe('MarketData history after a finish', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
  afterEach(() => vi.useRealTimers());

  it('keeps polling until the final row lands, then stops, ending on the true final prices', async () => {
    const nowBucket = Math.floor(Date.now() / 60_000);
    const early = { history: [marketSnapshot(nowBucket - 30)] };
    const final = MARKET_PRICES.map((p) => (p.horse_id === 'h3' ? { ...p, win: 0.9 } : p.joined ? { ...p, win: 0.03 } : p));
    const answers = [early, { history: [...early.history, marketSnapshot(nowBucket, final, [])] }];
    const { data, f, settle } = await setup((fk) => {
      fk.races = () => Promise.resolve(marketRaces('Acme', [marketSummary('DONE', 'finished', -10 * HOUR)]));
      fk.race = (c) => Promise.resolve(marketRace(c, 'finished', 'Acme', { end_time: new Date(Date.now() - 60_000).toISOString() }));
      fk.history = () => Promise.resolve(answers[Math.min(fk.calls.history - 1, 1)]!);
    });
    expect(f.calls.history).toBe(1);
    expect(data.sections()[0]!.rows[0]!.runners[0]!.horse.horse_id).toBe('h1');
    await settle(60_000);
    expect(f.calls.history).toBe(2);
    expect(data.sections()[0]!.rows[0]!.runners[0]!.horse.horse_id).toBe('h3');
    await settle(5 * 60_000);
    expect(f.calls.history).toBe(2);
  });
});

describe('MarketData', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
  afterEach(() => vi.useRealTimers());

  it('builds the board for the live race, polling the market every minute', async () => {
    const { data, f, settle } = await setup();
    expect(data.loading()).toBe(false);
    expect(data.state()).toBe('board');
    expect(data.orgName()).toBe('Acme');
    expect(data.race()?.join_code).toBe('LIVE1');
    expect(data.sections()[0]!.rows.map((r) => r.id)).toEqual(['win', 'podium']);
    expect(f.calls.markets).toBe(1);
    await settle(60_000);
    expect(f.calls.markets).toBe(2);
  });

  it('keeps the last board when a poll fails', async () => {
    const { data, f, settle } = await setup();
    f.markets = () => Promise.reject(new ApiError('NETWORK_ERROR', 'down', 0));
    await settle(60_000);
    expect(f.calls.markets).toBe(2);
    expect(data.state()).toBe('board');
    expect(data.sections().length).toBeGreaterThan(0);
  });

  it('says so when the first load fails', async () => {
    const { data } = await setup((f) => (f.markets = () => Promise.reject(new ApiError('NETWORK_ERROR', 'down', 0))));
    expect(data.loading()).toBe(false);
    expect(data.state()).toEqual({ kind: 'error' });
  });

  it('shows the last history snapshot as final prices once finished, with the next race', async () => {
    const { data, f } = await setup((f) => {
      f.races = () => Promise.resolve(marketRaces('Acme', [marketSummary('DONE', 'finished', -10 * HOUR), marketSummary('NEXT', 'pending', 3 * HOUR)]));
      f.race = (c) => Promise.resolve(marketRace(c, 'finished'));
    });
    expect(f.calls.markets).toBe(0);
    expect(data.finished()).toBe(true);
    expect(data.state()).toBe('board');
    expect(data.sections()[0]!.rows[0]!.runners[0]!.horse.horse_id).toBe('h3');
    expect(data.next()?.join_code).toBe('NEXT');
    expect(data.history()?.length).toBe(3);
  });

  it('says no price history for a finished race with none', async () => {
    const { data } = await setup((f) => {
      f.races = () => Promise.resolve(marketRaces('Acme', [marketSummary('DONE', 'finished', -10 * HOUR)]));
      f.race = (c) => Promise.resolve(marketRace(c, 'finished'));
      f.history = () => Promise.resolve({ history: [] });
    });
    expect(data.state()).toEqual({ kind: 'no-history', raceName: 'Race DONE' });
  });

  it('says no races when the org has none to show', async () => {
    const { data } = await setup((f) => (f.races = () => Promise.resolve(marketRaces('Acme', [marketSummary('NEXT', 'pending', HOUR)]))));
    expect(data.state()).toEqual({ kind: 'no-races' });
    expect(data.next()?.join_code).toBe('NEXT');
  });

  it('counts down to opening for a race whose market is not open yet', async () => {
    const { data } = await setup((f) => (f.markets = () => Promise.resolve({ open: false, opens_in_seconds: 300 })));
    const s = data.state();
    expect(s !== 'board' && s.kind === 'not-open' && s.anchor.timeLeftSeconds).toBe(300);
  });

  it('hides not-joined runners until the toggle is on, and remembers the toggle', async () => {
    const { data, storage } = await setup();
    const winIds = () => data.sections()[0]!.rows[0]!.runners.map((r) => r.horse.horse_id);
    expect(data.hasNotJoined()).toBe(true);
    expect(winIds()).not.toContain('nj');
    data.setShowNotJoined(true);
    expect(winIds()).toContain('nj');
    expect(storage.getItem(NOT_JOINED_KEY)).toBe('1');
    data.setShowNotJoined(false);
    expect(storage.getItem(NOT_JOINED_KEY)).toBeNull();
  });

  it('starts with the toggle as it was left', async () => {
    const { data } = await setup(undefined, new MemoryStorage({ [NOT_JOINED_KEY]: '1' }));
    expect(data.showNotJoined()).toBe(true);
  });

  it('follows a code to its own org once, and calls a second mismatch not found', async () => {
    const orgs = ['Quietco', 'Beta'];
    const { data, settle } = await setup((f) => {
      f.races = (org) => Promise.resolve(marketRaces(org, []));
      f.race = (c) => Promise.resolve(marketRace(c, 'live', orgs.shift()));
    }, new MemoryStorage(), 'XYZ');
    const target = data.redirect();
    expect(target).toEqual({ org: 'Quietco', code: 'XYZ' });
    expect(data.loading()).toBe(true);
    data.follow(target!);
    for (let i = 0; i < 5; i++) await settle(1);
    expect(data.org()).toBe('Quietco');
    expect(data.redirect()).toBeNull();
    expect(data.notFound()).toEqual({ race: 'XYZ' });
  });

  it('follows the same stale link again once the visitor has left the org it moved to', async () => {
    const { data, settle, f } = await setup((f) => {
      f.races = (org) => Promise.resolve(marketRaces(org, []));
      f.race = (c) => Promise.resolve(marketRace(c, 'live', 'Quietco'));
    }, new MemoryStorage(), 'XYZ');
    data.follow(data.redirect()!);
    for (let i = 0; i < 5; i++) await settle(1);
    expect(data.notFound()).toEqual({ race: 'XYZ' });
    f.race = (c) => Promise.resolve(marketRace(c, 'live', 'Quietco'));
    data.org.set('Acme');
    for (let i = 0; i < 5; i++) await settle(1);
    expect(data.redirect()).toEqual({ org: 'Quietco', code: 'XYZ' });
    expect(data.notFound()).toBeNull();
  });

  it('stops looking up a code the API says does not exist', async () => {
    const { data, f, settle } = await setup((fk) => {
      fk.races = (org) => Promise.resolve(marketRaces(org, []));
      fk.race = () => Promise.reject(new ApiError('RACE_NOT_FOUND', 'no', 404));
    }, new MemoryStorage(), 'XYZ');
    expect(data.notFound()).toEqual({ race: 'XYZ' });
    const calls = f.calls.race;
    await settle(5 * 60_000);
    expect(f.calls.race).toBe(calls);
  });

  it('names the org when it does not exist', async () => {
    const { data } = await setup((f) => (f.races = () => Promise.reject(new ApiError('ORG_NOT_FOUND', 'no', 404))));
    expect(data.loading()).toBe(false);
    expect(data.notFound()).toEqual({ org: 'Acme' });
  });
});
