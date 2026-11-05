import { TestBed } from '@angular/core/testing';
import type { GetMarketHistoryResponse, GetMarketsResponse, GetRaceResponse, ListOrgRacesResponse, RaceSummary } from '@token-derby/shared';
import { ApiError } from '@token-derby/ui';
import { MarketApi } from '../market/market-api';
import { RaceApi } from '../race/race-api';
import { OrgApi } from './org-api';
import { OrgData } from './org-data';

const summary = (code: string, status: RaceSummary['status'], startInMs = 0): RaceSummary => ({
  race_id: code, name: code, join_code: code, status,
  start_time: new Date(Date.now() + startInMs).toISOString(), end_time: new Date(Date.now() + startInMs + 3600_000).toISOString(),
} as RaceSummary);

class FakeOrgApi {
  racesCalls = 0; standingsCalls = 0;
  racesResult: () => Promise<ListOrgRacesResponse> = () => Promise.resolve({ org_name: 'Acme', races: [] });
  races() { this.racesCalls++; return this.racesResult(); }
  standings() { this.standingsCalls++; return Promise.resolve({ standings: null }); }
}
class FakeRaceApi {
  calls = 0;
  result: () => Promise<GetRaceResponse> = () => Promise.resolve({ join_code: 'LIVE', status: 'live', horses: [] } as unknown as GetRaceResponse);
  race() { this.calls++; return this.result(); }
}

class FakeMarketApi {
  marketsCalls = 0; historyCalls = 0;
  marketsResult: () => Promise<GetMarketsResponse> = () => Promise.resolve({ open: false, opens_in_seconds: 60 });
  historyResult: () => Promise<GetMarketHistoryResponse> = () => Promise.resolve({ history: [] });
  markets() { this.marketsCalls++; return this.marketsResult(); }
  history() { this.historyCalls++; return this.historyResult(); }
}

async function setup(prime: (org: FakeOrgApi, race: FakeRaceApi, market: FakeMarketApi) => void = () => undefined) {
  const org = new FakeOrgApi();
  const race = new FakeRaceApi();
  const market = new FakeMarketApi();
  prime(org, race, market);
  // Provided like the org route provides it, so its polls are ordinary root effects.
  TestBed.configureTestingModule({ providers: [OrgData, { provide: OrgApi, useValue: org }, { provide: RaceApi, useValue: race }, { provide: MarketApi, useValue: market }] });
  const data = TestBed.inject(OrgData);
  data.name.set('Acme');
  const settle = async (ms = 0) => { TestBed.tick(); await vi.advanceTimersByTimeAsync(ms); TestBed.tick(); };
  // The live race's poll is scheduled only once the races show a live one. Each round advances 1ms because
  // the fake clock files a 0ms timer just after "now", so advancing by 0 can miss it.
  for (let i = 0; i < 3; i++) await settle(1);
  return { data, org, race, market, settle };
}

describe('OrgData', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
  afterEach(() => vi.useRealTimers());

  it('loads the races and standings once the name is set', async () => {
    const { data, org } = await setup();
    expect(org.racesCalls).toBe(1);
    expect(org.standingsCalls).toBe(1);
    expect(data.races()?.org_name).toBe('Acme');
  });

  it('polls every minute while a race is live, and loads the live race', async () => {
    const { org, race, data, settle } = await setup((o) => (o.racesResult = () => Promise.resolve({ org_name: 'Acme', races: [summary('LIVE', 'live')] })));
    expect(race.calls).toBe(1);
    expect(data.liveRace()?.join_code).toBe('LIVE');
    await settle(60_000);
    expect(org.racesCalls).toBe(2);
  });

  it('polls every ten minutes when nothing is live or starting within the hour', async () => {
    const { org, race, settle } = await setup((o) => (o.racesResult = () => Promise.resolve({ org_name: 'Acme', races: [summary('LATER', 'pending', 3 * 3600_000)] })));
    await settle(60_000);
    expect(org.racesCalls).toBe(1);
    await settle(9 * 60_000);
    expect(org.racesCalls).toBe(2);
    expect(race.calls).toBe(0);
  });

  it('flags an unknown org', async () => {
    const { data } = await setup((o) => (o.racesResult = () => Promise.reject(new ApiError('ORG_NOT_FOUND', 'nope', 404))));
    expect(data.notFound()).toBe(true);
  });

  it('flags other failures without hiding races it already had', async () => {
    let fail = false;
    const { data, settle } = await setup((o) => (o.racesResult = () => (fail ? Promise.reject(new ApiError('NETWORK_ERROR', 'x', 0)) : Promise.resolve({ org_name: 'Acme', races: [summary('LIVE', 'live')] }))));
    fail = true;
    await settle(60_000);
    expect(data.races()?.races).toHaveLength(1);
    expect(data.racesFailed()).toBe(false);
  });

  it('keeps the races when the live race fails to load', async () => {
    const { data } = await setup((o, r) => {
      o.racesResult = () => Promise.resolve({ org_name: 'Acme', races: [summary('LIVE', 'live')] });
      r.result = () => Promise.reject(new ApiError('NETWORK_ERROR', 'x', 0));
    });
    expect(data.races()?.races).toHaveLength(1);
    expect(data.liveRace()).toBeNull();
  });

  it('drops the previous org\u2019s data the moment the name changes', async () => {
    const { data } = await setup((o) => (o.racesResult = () => Promise.resolve({ org_name: 'Acme', races: [summary('LIVE', 'live')] })));
    expect(data.races()?.org_name).toBe('Acme');
    data.name.set('Other');
    TestBed.tick();
    expect(data.races()).toBeUndefined();
    expect(data.loading()).toBe(true);
  });

  describe('market panel', () => {
    const OPEN: GetMarketsResponse = { open: true, snapshot: { race_id: 'r', bucket: 9, computed_at: '', prices: [], not_joined: [] }, horses: [] };
    const liveThenDone = (market: FakeMarketApi, org: FakeOrgApi, race: FakeRaceApi, state: { finished: boolean }) => {
      org.racesResult = () => Promise.resolve({ org_name: 'Acme', races: [{ ...summary('RACE', state.finished ? 'finished' : 'live'), ...(state.finished ? { end_time: new Date(Date.now() - 11 * 60_000).toISOString() } : {}) }] });
      race.result = () => Promise.resolve({ join_code: 'RACE', status: state.finished ? 'finished' : 'live', horses: [{ horse_id: 'a', name: 'A', colors: {}, current_tokens: 1 }] } as unknown as GetRaceResponse);
      market.marketsResult = () => Promise.resolve(OPEN);
      market.historyResult = () => Promise.resolve({ history: [OPEN.open ? OPEN.snapshot : (undefined as never)] });
    };

    it('polls the live race\u2019s market and history every minute', async () => {
      const { market, settle } = await setup((o, r, m) => liveThenDone(m, o, r, { finished: false }));
      expect([market.marketsCalls, market.historyCalls]).toEqual([1, 1]);
      await settle(60_000);
      expect([market.marketsCalls, market.historyCalls]).toEqual([2, 2]);
    });

    it('holds the dashboard loader until the market answers once', async () => {
      let release!: () => void;
      const { data, settle } = await setup((o, r, m) => {
        liveThenDone(m, o, r, { finished: false });
        m.marketsResult = () => new Promise((res) => { release = () => res(OPEN); });
      });
      expect(data.dashboardLoading()).toBe(true);
      release();
      await settle(1);
      expect(data.dashboardLoading()).toBe(false);
    });

    it('keeps its last live view, without the loader or an error, while a finished race\u2019s history reloads', async () => {
      const state = { finished: false };
      const { data, market, settle } = await setup((o, r, m) => liveThenDone(m, o, r, state));
      expect(data.dashboardLoading()).toBe(false);
      // The page reads these on every render, which is what lets them carry the live values forward.
      expect(data.market()).toEqual(OPEN);
      expect(data.marketHorses()).toHaveLength(1);
      let release!: () => void;
      market.historyResult = () => new Promise((res) => { release = () => res({ history: [] }); });
      state.finished = true;
      await settle(60_000);
      // The live race has ended: markets stop, the finished race's details load afresh, and its history is in flight.
      expect(data.dashboardLoading()).toBe(false);
      expect(data.marketFailed()).toBe(false);
      expect(data.market()).toEqual(OPEN);
      expect(data.marketHorses().map((h) => h.horse_id)).toEqual(['a']);
      release();
      await settle(1);
      expect(data.dashboardLoading()).toBe(false);
    });

    it('keeps the last open prices when the market closes before the race reads finished', async () => {
      const { data, market, settle } = await setup((o, r, m) => liveThenDone(m, o, r, { finished: false }));
      expect(data.market()).toEqual(OPEN);
      market.marketsResult = () => Promise.resolve({ open: false } as GetMarketsResponse);
      await settle(60_000);
      expect(data.market()).toEqual(OPEN);
    });

    it('stops polling the history once the race finished long enough ago', async () => {
      const state = { finished: false };
      const { market, settle } = await setup((o, r, m) => liveThenDone(m, o, r, state));
      state.finished = true;
      await settle(60_000);
      const calls = market.historyCalls;
      await settle(5 * 60_000);
      expect(market.historyCalls).toBe(calls);
    });

    it('keeps polling the history until the final row lands, then stops', async () => {
      const nowBucket = Math.floor(Date.now() / 60_000);
      const row = (bucket: number) => ({ race_id: 'r', bucket, computed_at: '', prices: [], not_joined: [] });
      const { data, market, settle } = await setup((o, r, m) => {
        o.racesResult = () => Promise.resolve({ org_name: 'Acme', races: [{ ...summary('DONE', 'finished'), end_time: new Date(Date.now() - 60_000).toISOString() }] });
        r.result = () => Promise.resolve({ join_code: 'DONE', status: 'finished', horses: [] } as unknown as GetRaceResponse);
        m.historyResult = () => Promise.resolve({ history: m.historyCalls > 1 ? [row(nowBucket - 30), row(nowBucket)] : [row(nowBucket - 30)] });
      });
      expect(market.historyCalls).toBe(1);
      expect(data.marketHistory()).toHaveLength(1);
      await settle(60_000);
      expect(market.historyCalls).toBe(2);
      expect(data.marketHistory()).toHaveLength(2);
      await settle(5 * 60_000);
      expect(market.historyCalls).toBe(2);
    });

    it('stops looking for a final row ten minutes after the race ended', async () => {
      const { market, settle } = await setup((o, r) => {
        o.racesResult = () => Promise.resolve({ org_name: 'Acme', races: [{ ...summary('DONE', 'finished'), end_time: new Date(Date.now() - 11 * 60_000).toISOString() }] });
        r.result = () => Promise.resolve({ join_code: 'DONE', status: 'finished', horses: [] } as unknown as GetRaceResponse);
      });
      await settle(5 * 60_000);
      expect(market.historyCalls).toBe(1);
    });

    it('flags a failed market without holding the loader', async () => {
      const { data } = await setup((o, r, m) => {
        liveThenDone(m, o, r, { finished: false });
        m.marketsResult = () => Promise.reject(new ApiError('NETWORK_ERROR', 'x', 0));
      });
      expect(data.marketFailed()).toBe(true);
      expect(data.dashboardLoading()).toBe(false);
    });

    it('polls nothing when the org has never run a race', async () => {
      const { market } = await setup();
      expect([market.marketsCalls, market.historyCalls]).toEqual([0, 0]);
    });
  });
});
