// Market data for the market page tests and previews. Not part of production builds.
import type {
  GetMarketHistoryResponse, GetMarketsResponse, GetRaceResponse, HorseColors, HorseView, ListOrgRacesResponse, MarketPrice, MarketSnapshot, RaceSummary,
} from '@token-derby/shared';

const colors = (body: string, mane = '#1a1a1a'): HorseColors => ({ body, mane, tail: mane, saddle: '#333333' });

type Runner = { id: string; name: string; jockey: string; body: string; division: number; tokens: number; rank: number };
const RUNNERS: Runner[] = [
  { id: 'h1', name: 's2d2', jockey: 'Guiom', body: '#C8102E', division: 1, tokens: 34_300_000, rank: 1 },
  { id: 'h2', name: 'death_to_tokens', jockey: 'Will', body: '#0F6E6E', division: 1, tokens: 11_300_000, rank: 3 },
  { id: 'h3', name: 'Clop Clip Seven', jockey: 'Omar', body: '#B8860B', division: 2, tokens: 11_400_000, rank: 2 },
  { id: 'h4', name: 'oh, claude!', jockey: 'Stu', body: '#6A4C93', division: 2, tokens: 9_400_000, rank: 4 },
];

export const MARKET_PRICES: MarketPrice[] = [
  { horse_id: 'h1', joined: true, win: 0.5, podium: 0.9, division: 0.7, divisionPodium: null },
  { horse_id: 'h2', joined: true, win: 0.2, podium: 0.7, division: 0.3, divisionPodium: null },
  { horse_id: 'h3', joined: true, win: 0.2, podium: 0.8, division: 0.6, divisionPodium: null },
  { horse_id: 'h4', joined: true, win: 0.1, podium: 0.6, division: 0.4, divisionPodium: null },
  { horse_id: 'nj', joined: false, win: 0.05, podium: 0.3, division: null, divisionPodium: null },
];

export const NOT_JOINED = [{ horse_id: 'nj', name: 'Late Arrival', colors: colors('#5F8D4E'), division: 2 }];

const iso = (msFromNow: number) => new Date(Date.now() + msFromNow).toISOString();
const HOUR = 3_600_000;

export function marketSummary(code: string, status: RaceSummary['status'], startInMs: number, extra: Partial<RaceSummary> = {}): RaceSummary {
  return { race_id: code, name: `Race ${code}`, join_code: code, status, start_time: iso(startInMs), end_time: iso(startInMs + 8 * HOUR), ...extra };
}

export function marketRaces(org: string, races: RaceSummary[]): ListOrgRacesResponse {
  return { org_name: org, races };
}

export function marketRace(code: string, status: RaceSummary['status'], org = 'Acme', extra: Partial<GetRaceResponse> = {}): GetRaceResponse {
  const horses = RUNNERS.map((r): HorseView => ({
    horse_id: r.id, stable_horse_id: `s-${r.id}`, xp: 0, user_id: `u-${r.id}`, user_name: r.jockey, name: r.name, colors: colors(r.body),
    current_tokens: r.tokens, scored_tokens: r.tokens, joined_at: iso(-2 * HOUR), last_heartbeat: iso(0), rank: r.rank, division: r.division,
  }));
  return {
    race_id: code, name: `Race ${code}`, join_code: code, status, organisation_name: org,
    start_time: iso(status === 'pending' ? HOUR : -2 * HOUR), end_time: iso(status === 'finished' ? -HOUR : 6 * HOUR),
    tz: 'Europe/London', max_participants: 20, created_at: iso(-24 * HOUR), horses, server_time: iso(0),
    time_left_seconds: status === 'live' ? 6 * 3600 : 0, league_division_names: ['Premier', 'Contenders'], ...extra,
  } as GetRaceResponse;
}

export function marketSnapshot(bucket: number, prices = MARKET_PRICES, notJoined = NOT_JOINED): MarketSnapshot {
  return { race_id: 'r', bucket, computed_at: new Date(bucket * 60_000).toISOString(), prices: prices.filter((p) => p.joined || notJoined.some((n) => n.horse_id === p.horse_id)), not_joined: notJoined };
}

export function openMarkets(notJoined = NOT_JOINED): GetMarketsResponse {
  return { open: true, snapshot: marketSnapshot(Math.floor(Date.now() / 60_000), MARKET_PRICES, notJoined), horses: [] };
}

/** Three snapshots, the last with h3 leading the win market, so "final prices" can be told apart from live ones. */
export function marketHistory(): GetMarketHistoryResponse {
  const start = Math.floor(Date.now() / 60_000) - 120;
  const final = MARKET_PRICES.map((p) => (p.horse_id === 'h3' ? { ...p, win: 0.9 } : p.joined ? { ...p, win: 0.03 } : p));
  return { history: [marketSnapshot(start), marketSnapshot(start + 5), marketSnapshot(start + 10, final, [])] };
}
