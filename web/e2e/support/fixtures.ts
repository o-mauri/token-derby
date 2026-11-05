// Route maps for fakeApi, built from the site's preview fixtures so tests and /preview-* pages share data.
import type {
  CliAuthApproveResponse, DeleteDeviceResponse, DeviceRecord, DivisionConfig, GetLeagueStandingsResponse, GetMarketHistoryResponse, GetMarketsResponse, GetOrgLeagueResponse, GetOrgRaceSettingsResponse,
  GetJockeyResponse, GetOrgScheduleResponse, GetOrgSlackResponse, GetOrgWebhookResponse, GetOrganisationResponse, GetRaceResponse, GetRaceSeriesResponse, League,
  ListDevicesResponse, ListOrgRacesResponse, ListOrganisationsResponse, ListStableResponse, OrgMembersResponse, SetOrgRaceSettingsResponse, StableHorse, UpdateJockeyResponse, WebSessionsDeleteAllResponse,
} from '@token-derby/shared';
import { PREVIEW_ORG, previewLiveRace, previewMarketHistory, previewMarkets, previewOrgRaces, previewOrgStandings, type OrgPreviewOptions } from '../../projects/site/src/app/preview/org-fixture';
import { marketHistory, marketRace, marketRaces, marketSummary, openMarkets } from '../../projects/site/src/app/preview/market-fixture';
import { PREVIEW_JOIN_CODE, PREVIEW_SERIES, previewRace, type PreviewRaceState } from '../../projects/site/src/app/preview/race-fixture';
import { ok, type Routes } from './fake-api';

export { PREVIEW_JOIN_CODE, PREVIEW_ORG };

export const notFound = (code: string, message = 'Not found') => ({ status: 404, body: { code, message } });

export const STABLE: StableHorse[] = [
  { stable_horse_id: 'h1', name: 'Gallopz', colors: { body: '#8B4513', mane: '#000000', tail: '#000000', saddle: '#C0392B' }, created_at: '2026-05-14T10:00:00Z',
    xp: 900, races_entered: 30, wins: 4, podiums: 9, total_tokens: 1_234_000, total_finishing_position: 75,
    hats: [{ id: 'party_hat', obtained_at: '2026-01-02T10:00:00Z' }, { id: 'cowboy_hat', obtained_at: '2026-05-01T10:00:00Z' }], equipped_hat: 1 },
  { stable_horse_id: 'h2', name: 'Comet', colors: { body: '#FFFFFF', mane: '#000000', tail: '#000000', saddle: '#1B4F72' }, created_at: '2026-06-01T10:00:00Z',
    xp: 420, races_entered: 12, wins: 1, podiums: 4, total_tokens: 900_000, total_finishing_position: 42, hats: [], equipped_hat: null },
];

/** Your stable, as the signed-in home card and /paddock read it. */
export function stableRoutes(horses: StableHorse[] = STABLE): Routes {
  return { 'GET /api/jockey/me/horses': ok<ListStableResponse>({ horses }) };
}

/** Everything /paddock loads: your jockey and your stable. */
export function paddockRoutes(horses: StableHorse[] = STABLE): Routes {
  return {
    'GET /api/jockey/me': ok<GetJockeyResponse>({ user_id: 'u1', display_name: 'Omar', created_at: '2026-05-14T10:00:00Z', email: 'omar@example.com' }),
    ...stableRoutes(horses),
  };
}

export function myOrgs(names: string[] = ['Stackone', 'acme', 'NightOwls']): Routes {
  const body: ListOrganisationsResponse = { organisations: names.map((org_name, i) => ({ org_id: `o${i}`, org_name })) };
  // The signed-in home also reads your stable to dress your card.
  return { 'GET /api/organisations': ok<ListOrganisationsResponse>(body), ...stableRoutes() };
}

/** The public org pages (dashboard, races, league) for `PREVIEW_ORG`, with a live race by default. */
export function orgRoutes(opts: Partial<OrgPreviewOptions> = {}): Routes {
  const o: OrgPreviewOptions = { state: 'live', league: true, long: false, ...opts };
  const base = `/api/organisations/${PREVIEW_ORG}`;
  return {
    [`GET ${base}/races`]: ok<ListOrgRacesResponse>(previewOrgRaces(o)),
    [`GET ${base}/league/standings`]: ok<GetLeagueStandingsResponse>({ standings: previewOrgStandings(o) }),
    [`GET /api/races/${PREVIEW_JOIN_CODE}`]: ok<GetRaceResponse>(previewLiveRace(o)),
    [`GET /api/races/${PREVIEW_JOIN_CODE}/series`]: ok<GetRaceSeriesResponse>(PREVIEW_SERIES),
    // The dashboard's MARKET panel prices the live race.
    [`GET /api/races/${PREVIEW_JOIN_CODE}/markets`]: ok<GetMarketsResponse>(previewMarkets(o)),
    [`GET /api/races/${PREVIEW_JOIN_CODE}/markets/history`]: ok<GetMarketHistoryResponse>(previewMarketHistory(o)),
  };
}

export const MARKET_ORG = 'Acme';
export const MARKET_CODE = 'LIVE';

/** The market pages for org Acme: a live race (LIVE) and a finished one (DONE), both with prices and history. */
export function marketRoutes(): Routes {
  const races = marketRaces(MARKET_ORG, [marketSummary(MARKET_CODE, 'live', -2 * 3_600_000), marketSummary('DONE', 'finished', -9 * 3_600_000)]);
  return {
    [`GET /api/organisations/${MARKET_ORG}/races`]: ok<ListOrgRacesResponse>(races),
    [`GET /api/races/${MARKET_CODE}`]: ok<GetRaceResponse>(marketRace(MARKET_CODE, 'live', MARKET_ORG)),
    [`GET /api/races/${MARKET_CODE}/markets`]: ok<GetMarketsResponse>(openMarkets()),
    [`GET /api/races/${MARKET_CODE}/markets/history`]: ok<GetMarketHistoryResponse>(marketHistory()),
  };
}

/** One race at `PREVIEW_JOIN_CODE` in the given state. */
export function raceRoutes(state: PreviewRaceState): Routes {
  return {
    [`GET /api/races/${PREVIEW_JOIN_CODE}`]: ok<GetRaceResponse>(previewRace(state)),
    [`GET /api/races/${PREVIEW_JOIN_CODE}/series`]: ok<GetRaceSeriesResponse>(PREVIEW_SERIES),
  };
}

/** The org record; `owner` decides whether the signed-in test user (u1) created it. */
export function orgRecord(owner = true): GetOrganisationResponse {
  return {
    org_id: 'o1', org_name: PREVIEW_ORG, org_join_token: 'td_join_9fA3q7Kd2', created_at: '2026-05-14T10:00:00Z',
    creator_user_id: owner ? 'u1' : 'u9', creator_user_name: 'Omar',
    access: { allowed_domains: ['stackone.com'], join_token_enabled: true, domain_join_enabled: true, restrict_to_allowed_domains: false },
  };
}

/** The org pages as a signed-in member sees them: the public routes plus the org record. */
export function memberOrgRoutes(owner = true): Routes {
  return { ...orgRoutes(), [`GET /api/organisations/${PREVIEW_ORG}`]: ok<GetOrganisationResponse>(orgRecord(owner)) };
}

const members: OrgMembersResponse = { members: [
  { user_id: 'u1', user_name: 'Omar', joined_at: '2026-05-14T10:00:00Z', linked_email: true, matches_domain: 'yes' },
  { user_id: 'u2', user_name: 'Dana', joined_at: '2026-05-23T10:00:00Z', linked_email: true, matches_domain: 'no' },
  { user_id: 'u3', user_name: 'Sam', joined_at: '2026-06-01T10:00:00Z', linked_email: false, matches_domain: 'n/a' },
] };
const divisions: DivisionConfig[] = [{ name: 'Premier', cap: 8 }, { name: 'Championship', cap: 8 }];
const league: League = {
  weekdays: [1, 2, 3, 4, 5], start_local: '09:00', end_local: '17:30', tz: 'Europe/London', race_name: 'Daily Derby', max_participants: 20,
  org_id: 'o1', created_at: '2026-05-14T10:00:00Z', creator_user_id: 'u1', creator_user_name: 'Omar',
  divisions, boundaries: [2], races_per_season: 10, current_season: 3, status: 'active',
};

/** Every org settings endpoint, as an owner with a running league and nothing else configured. */
export function settingsRoutes(owner = true): Routes {
  const base = `/api/organisations/${PREVIEW_ORG}`;
  return {
    ...memberOrgRoutes(owner),
    [`GET ${base}/members`]: ok<OrgMembersResponse>(members),
    [`GET ${base}/schedule`]: ok<GetOrgScheduleResponse>({ schedule: null }),
    [`GET ${base}/league`]: ok<GetOrgLeagueResponse>({ league }),
    [`GET ${base}/race-settings`]: ok<GetOrgRaceSettingsResponse>({ settings: null }),
    [`PUT ${base}/race-settings`]: (req) => ok<SetOrgRaceSettingsResponse>({
      settings: { org_id: 'o1', ...(req.body as Omit<SetOrgRaceSettingsResponse['settings'], 'org_id' | 'updated_at' | 'updated_by_user_id'>), updated_at: '', updated_by_user_id: 'u1' },
    }),
    [`GET ${base}/webhook`]: ok<GetOrgWebhookResponse>({ webhook_url: null }),
    [`GET ${base}/slack`]: ok<GetOrgSlackResponse>({ configured: false, channel_id: null, messages: null, digest: null }),
  };
}

export const DEVICES: DeviceRecord[] = [
  { device_id: 'd1', label: 'omar-mbp', created_at: '2026-09-12T10:00:00Z', last_seen_at: '2026-10-06T11:58:00Z' },
  { device_id: 'd2', label: 'old-laptop', created_at: '2026-08-01T10:00:00Z', last_seen_at: '2026-09-01T10:00:00Z' },
];

/** The account page's endpoints: devices, rename and both sign-outs, plus home's orgs list to land on. */
export function accountRoutes(): Routes {
  const devices: ListDevicesResponse = { devices: DEVICES, has_legacy_credential: false };
  return {
    ...myOrgs(),
    'GET /api/devices': ok<ListDevicesResponse>(devices),
    'DELETE /api/devices/d2': ok<DeleteDeviceResponse>({ ok: true }),
    'PUT /api/jockey/me': (req) => ok<UpdateJockeyResponse>({ user_id: 'u1', display_name: (req.body as { display_name: string }).display_name }),
    'DELETE /api/web-sessions': ok<{ deleted: boolean }>({ deleted: true }),
    'DELETE /api/web-sessions/all': ok<WebSessionsDeleteAllResponse>({ signed_out: 2 }),
  };
}

export const cliApproved = (label: string) => ok<CliAuthApproveResponse>({ label });
