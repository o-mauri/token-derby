import type { CollectedHat, HatId, HorseColors, HorseView, MarketSnapshot, Race, RaceStatus, RaceSummary, RaceView, OrganisationSummary, OrgAccessSettings, StableHorse, RaceSchedule, League, DivisionConfig, ModifierId, ModifierSettings, SeasonStandings, RaceSettings } from './types.js';

export type CreateRaceRequest = {
  name: string;
  start_time: string;
  end_time: string;
  tz: string;
  max_participants?: number;
  organisation_name?: string;
  // Mechanics a one-off race opts into. A race in an org takes the org's
  // configuration instead, so this is only read when there is no org.
  modifiers?: ModifierId[];
};

export type CreateRaceResponse = {
  race_id: string;
  join_code: string;
  admin_code: string;
};

export type GetRaceResponse = RaceView;

export type JoinRaceRequest = {
  stable_horse_id: string;
};

export type JoinRaceResponse = {
  horse_id: string;
  heartbeat_token: string;
};

// The CLI's account of its previous beat, sent with the next one so the server can
// check it against what it applied. Absent on a process's first beat.
export type HeartbeatLedger = {
  seq: number;                             // the previous beat's seq
  components: Record<string, number>;      // that beat's per-family tokens, as the CLI sent them
  counted: Record<string, number>;         // the CLI's running total per family through that beat
};

export type HeartbeatRequest = {
  seq: number;
  components?: Record<string, number>;     // per-family deltas (each ≥ 0); legacy keys accepted
  delta?: number;                         // legacy single delta (pre-multi-model CLIs)
  previous?: HeartbeatLedger;
};

export type HeartbeatResponse = {
  race_status: RaceStatus;
  server_time: string;
  time_left_seconds: number;
  horses: HorseView[];
  race: Race;
  last_seq: number;
};

export type SeriesPoint = {
  t: number; // server epoch ms
  d: number; // raw tokens produced in this beat
  // Scored distance for the same beat, when a modifier changed it. Omitted when
  // it equals `d`, which is every beat of a race running no mechanics -- read it
  // as `s ?? d`. Absent on points written before scored distance was recorded.
  s?: number;
};

export type GetRaceSeriesResponse = {
  start_ms: number; // race window start (epoch ms)
  end_ms: number;   // race window end (epoch ms)
  horses: Array<{
    horse_id: string;
    points: SeriesPoint[]; // time-ordered; may be empty
  }>;
};

export type EndRaceResponse = {
  ok: true;
};

export type CreateOrganisationRequest = {
  name: string;
};

export type CreateOrganisationResponse = {
  org_id: string;
  org_name: string;
  org_join_token: string;
};

export type JoinOrganisationRequest = {
  // Optional: omitted means "join by my email domain", which only resolves an
  // org that has claimed that domain.
  join_token?: string;
};

export type JoinOrganisationResponse = {
  org_id: string;
  org_name: string;
};

export type ListOrganisationsResponse = {
  organisations: OrganisationSummary[];
};

export type GetOrganisationResponse = {
  org_id: string;
  org_name: string;
  org_join_token: string;
  created_at: string;
  creator_user_id: string;
  creator_user_name: string;
  // The access settings the Access tab renders. Always present: the db layer
  // defaults them, so a pre-Phase-3 org reads as today's behaviour rather than
  // as absent.
  access: OrgAccessSettings;
};

export type OrgMembersResponse = {
  members: {
    user_id: string;
    user_name: string;
    joined_at: string;
    // Owner-only. The server omits both keys entirely for a non-owner caller
    // — never sends `false`/`n/a` in their place — so the disclosure is the
    // presence of the key, not just its value.
    linked_email?: boolean;
    matches_domain?: 'yes' | 'no' | 'n/a';
  }[];
};

export type RemoveOrgMemberResponse = { ok: true };

export type ListOrgRacesResponse = {
  org_name: string;
  races: RaceSummary[];
};

export type LeaderboardEntry = {
  name: string;          // stable horse name
  owner_name: string;    // owning member's display name
  wins: number;
  podiums: number;
  xp: number;
  races_entered: number;
};

export type GetOrgLeaderboardResponse = {
  org_name: string;
  horses: LeaderboardEntry[];   // all org horses, sorted by xp descending
};

export type InitJockeyRequest = {
  display_name: string;
};

export type InitJockeyResponse = {
  user_id: string;
  display_name: string;
  secret_token: string;
};

export type GetJockeyResponse = {
  user_id: string;
  display_name: string;
  created_at: string;
  email?: string;
  device_label?: string;
};

export type UpdateJockeyRequest = {
  display_name: string;
};

export type UpdateJockeyResponse = {
  user_id: string;
  display_name: string;
};

export type ListStableResponse = {
  horses: StableHorse[];
};

export type CreateStableHorseRequest = {
  name: string;
  colors: HorseColors;
};

export type CreateStableHorseResponse = StableHorse;

export type UpdateStableHorseRequest = {
  name?: string;
  colors?: HorseColors;
};

export type UpdateStableHorseResponse = StableHorse;

export type DeleteStableHorseResponse = {
  ok: true;
};

// A whole-settings replace, not a patch: the Access tab renders all four
// fields and saves all four, so an omitted field is a malformed request rather
// than "leave this one alone". Rotation is deliberately NOT a field here — see
// RotateOrgJoinTokenResponse.
export type SetOrgAccessRequest = OrgAccessSettings;
export type SetOrgAccessResponse = { access: OrgAccessSettings };

// The new token is returned because rotating is the only moment it is shown in
// the rotation flow. Nothing else about the org comes back — widening an org
// response with the token would leak it to every caller of that endpoint.
export type RotateOrgJoinTokenResponse = { org_join_token: string };

export type SetOrgWebhookRequest = { url: string };
export type SetOrgWebhookResponse = { webhook_url: string; webhook_secret: string };
export type GetOrgWebhookResponse = { webhook_url: string | null };
export type DeleteOrgWebhookResponse = { ok: true };

export type OrgSlackMessages = {
  race_created: boolean;
  race_ended: boolean;
  league_season_ended: boolean;
  weekly_digest: boolean;
  release_published: boolean;
};
export type OrgSlackDigest = { weekday: number; time_local: string; tz: string };
export type SetOrgSlackRequest = {
  bot_token?: string;          // omit on update to keep the stored token
  channel_id: string;
  messages: OrgSlackMessages;
  digest?: OrgSlackDigest;
};
export type GetOrgSlackResponse = {
  configured: boolean;
  channel_id: string | null;
  messages: OrgSlackMessages | null;
  digest: OrgSlackDigest | null;
};
export type DeleteOrgSlackResponse = { ok: true };

export type ReleaseComponent = 'cli' | 'site';

export type AnnounceReleaseRequest = {
  component: ReleaseComponent;
  version: string;    // x.y.z
  date: string;       // YYYY-MM-DD
  changes: string[];  // 1-20 non-empty entries
};

export type AnnounceReleaseResponse =
  | { announced: true; orgs_notified: number }
  | { announced: false; reason: 'duplicate' };

export type RollHatResponse =
  | { result: 'hat'; collected: CollectedHat; hat_index: number; remaining_rolls: number }
  | { result: 'duplicate'; hat_id: HatId; variant?: number; xp_awarded: number; new_xp: number; remaining_rolls: number }
  | { result: 'no_hat'; xp_awarded: number; new_xp: number; remaining_rolls: number };

export type EquipHatRequest = {
  hat_index: number | null;   // null = unequip
};

export type EquipHatResponse = StableHorse;

export type SetOrgScheduleRequest = {
  weekdays: number[];
  start_local: string;
  end_local: string;
  tz: string;
  race_name?: string;
  max_participants?: number;
};
export type SetOrgScheduleResponse = { schedule: RaceSchedule };
export type GetOrgScheduleResponse = { schedule: RaceSchedule | null };
export type DeleteOrgScheduleResponse = { ok: true };

export type SetOrgLeagueRequest = {
  divisions: DivisionConfig[];
  boundaries: number[];
  races_per_season: number;
  weekdays: number[];
  start_local: string;
  end_local: string;
  tz: string;
  race_name?: string;
  max_participants?: number;
};
export type SetOrgLeagueResponse = { league: League };
export type GetOrgLeagueResponse = { league: League | null };
export type DeleteOrgLeagueResponse = { ok: true };

export type GetLeagueStandingsResponse = { standings: SeasonStandings | null };

export type GetOrgRaceSettingsResponse = { settings: RaceSettings | null };
export type SetOrgRaceSettingsRequest = { modifiers?: ModifierSettings };
export type SetOrgRaceSettingsResponse = { settings: RaceSettings };

export type MarketHorse = {
  horse_id: string;
  name: string;
  colors: HorseColors;
  joined: boolean;
  division?: number;
  scored_tokens: number;
};

// `open: false` before MARKET_OPEN_MIN has elapsed (with a countdown) and
// again once the race has finished (no countdown — it's simply over).
export type GetMarketsResponse =
  | { open: false; opens_in_seconds?: number }
  | { open: true; snapshot: MarketSnapshot; horses: MarketHorse[] };

export type GetMarketHistoryResponse = {
  history: MarketSnapshot[];
};
