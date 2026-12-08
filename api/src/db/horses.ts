import { PutCommand, QueryCommand, UpdateCommand, GetCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from './client.js';
import { horseKey, parseHorseId, RACE_PK_PREFIX, HORSE_SK_PREFIX } from './keys.js';
import { MODEL_FAMILIES, LEGACY_FAMILY_KEYS, zeroPerFamily } from '@token-derby/shared';
import type { Horse, RecentEvent, ModelFamily, ModifierStates } from '@token-derby/shared';
import type { AchievementState } from '../lib/evaluate-achievements.js';

export async function putHorse(race_id: string, horse: Horse, heartbeat_token: string): Promise<void> {
  await ddb.send(new PutCommand({
    TableName: TABLE,
    Item: {
      ...horseKey(race_id, horse.horse_id),
      model_tokens: zeroPerFamily(),
      ...horse,
      heartbeat_token,
    },
    ConditionExpression: 'attribute_not_exists(pk)',
  }));
}

export async function listHorses(race_id: string): Promise<Horse[]> {
  const items: Record<string, any>[] = [];
  let ExclusiveStartKey: Record<string, any> | undefined;
  do {
    const page = await ddb.send(new QueryCommand({
      TableName: TABLE,
      KeyConditionExpression: 'pk = :pk AND begins_with(sk, :hp)',
      ExpressionAttributeValues: {
        ':pk': `${RACE_PK_PREFIX}${race_id}`,
        ':hp': HORSE_SK_PREFIX,
      },
      ExclusiveStartKey,
    }));
    items.push(...(page.Items ?? []));
    ExclusiveStartKey = page.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return items.map(pickHorse);
}

// No production callers (test helper only). Sets current_tokens without
// touching scored_tokens — a real caller would desync the two accumulators.
export async function updateHorseHeartbeat(
  race_id: string,
  horse_id: string,
  current_tokens: number,
  last_heartbeat: string,
  state: AchievementState,
): Promise<void> {
  const eav: Record<string, unknown> = {
    ':t': current_tokens,
    ':h': last_heartbeat,
    ':lx': state.live_xp,
    ':lr': state.last_rank ?? null,
    ':rs': state.racer_streak_ms,
    ':ra': state.racer_awards,
    ':ps': state.pacesetter_streak_ms,
    ':pa': state.pacesetter_awards,
    ':oa': state.overtake_awards,
    ':lta': state.lead_take_awards,
    ':wil': state.was_in_last,
    ':ca': state.comeback_awarded,
    ':re': state.recent_events,
    ':mst': state.marathon_streak_ms,
    ':ma': state.marathon_awards,
    ':cha': state.charge_awards,
    ':sta': state.stampede_awards,
    ':pwaw': state.pulled_away_awards,
    ':lpm': state.last_place_ms ?? 0,
  };
  const setParts = [
    'current_tokens = :t', 'last_heartbeat = :h', 'live_xp = :lx',
    'last_rank = :lr', 'racer_streak_ms = :rs', 'racer_awards = :ra',
    'pacesetter_streak_ms = :ps', 'pacesetter_awards = :pa',
    'overtake_awards = :oa', 'lead_take_awards = :lta',
    'was_in_last = :wil', 'comeback_awarded = :ca',
    'recent_events = :re',
    'marathon_streak_ms = :mst', 'marathon_awards = :ma', 'charge_awards = :cha',
    'stampede_awards = :sta', 'pulled_away_awards = :pwaw', 'last_place_ms = :lpm',
  ];
  const removeParts: string[] = [];

  if (state.last_stampede_at !== undefined) {
    setParts.push('last_stampede_at = :sa');
    eav[':sa'] = state.last_stampede_at;
  }
  if (state.last_pulled_away_at !== undefined) {
    setParts.push('last_pulled_away_at = :pwa');
    eav[':pwa'] = state.last_pulled_away_at;
  }
  if (state.led_since_warmup !== undefined) {
    setParts.push('led_since_warmup = :lsw');
    eav[':lsw'] = state.led_since_warmup;
  }
  if (state.last_took_lead_at !== undefined) {
    setParts.push('last_took_lead_at = :ltl');
    eav[':ltl'] = state.last_took_lead_at;
  }
  if (state.rank_at_half !== undefined) {
    setParts.push('rank_at_half = :rah');
    eav[':rah'] = state.rank_at_half;
  }
  if (state.last_gap_in_1st !== undefined) {
    setParts.push('last_gap_in_1st = :g');
    eav[':g'] = state.last_gap_in_1st;
  } else {
    removeParts.push('last_gap_in_1st');
  }

  const updateExpression = 'SET ' + setParts.join(', ')
    + (removeParts.length > 0 ? ' REMOVE ' + removeParts.join(', ') : '');

  await ddb.send(new UpdateCommand({
    TableName: TABLE,
    Key: horseKey(race_id, horse_id),
    UpdateExpression: updateExpression,
    ExpressionAttributeValues: eav,
    ConditionExpression: 'attribute_exists(pk)',
  }));
}

export async function setHorseFinalTokens(
  race_id: string,
  horse_id: string,
  final_tokens: number,
  final_scored_tokens: number,
): Promise<void> {
  try {
    await ddb.send(new UpdateCommand({
      TableName: TABLE,
      Key: horseKey(race_id, horse_id),
      UpdateExpression: 'SET final_tokens = :f, final_scored_tokens = :s',
      ConditionExpression: 'attribute_not_exists(final_tokens)',
      ExpressionAttributeValues: { ':f': final_tokens, ':s': final_scored_tokens },
    }));
  } catch (e: any) {
    if (e?.name !== 'ConditionalCheckFailedException') throw e;
  }
}

// Conditional XP-award marker. Only the first caller succeeds; subsequent
// callers return false so the stable-horse XP increment is not repeated.
export async function setHorseXpAwarded(
  race_id: string,
  horse_id: string,
  xp_awarded: number,
): Promise<boolean> {
  try {
    await ddb.send(new UpdateCommand({
      TableName: TABLE,
      Key: horseKey(race_id, horse_id),
      UpdateExpression: 'SET xp_awarded = :x',
      ConditionExpression: 'attribute_not_exists(xp_awarded)',
      ExpressionAttributeValues: { ':x': xp_awarded },
    }));
    return true;
  } catch (e: any) {
    if (e?.name === 'ConditionalCheckFailedException') return false;
    throw e;
  }
}

// Conditional marker so a race's achievements are applied once per horse.
export async function setHorseAchievementsApplied(race_id: string, horse_id: string): Promise<boolean> {
  try {
    await ddb.send(new UpdateCommand({
      TableName: TABLE,
      Key: horseKey(race_id, horse_id),
      UpdateExpression: 'SET ach_applied = :t',
      ConditionExpression: 'attribute_not_exists(ach_applied)',
      ExpressionAttributeValues: { ':t': true },
    }));
    return true;
  } catch (e: any) {
    if (e?.name === 'ConditionalCheckFailedException') return false;
    throw e;
  }
}

export type HorseHeartbeatRecord = {
  current_tokens: number;
  scored_tokens?: number;
  modifier_states?: ModifierStates;
  last_heartbeat: string;
  last_seq: number;
  model_tokens?: Record<ModelFamily, number>;
  // What the CLI's own running total is measured from; see heartbeat-ledger.ts.
  // Absent on a horse that has not yet beaten since the ledger existed.
  ledger_base?: Record<ModelFamily, number>;
  live_xp: number;
  last_rank: number | undefined;
  racer_streak_ms: number;
  racer_awards: number;
  pacesetter_streak_ms: number;
  pacesetter_awards: number;
  overtake_awards: number;
  lead_take_awards: number;
  last_stampede_at: number | undefined;
  was_in_last: boolean;
  comeback_awarded: boolean;
  last_gap_in_1st: number | undefined;
  last_pulled_away_at: number | undefined;
  recent_events: RecentEvent[];
  marathon_streak_ms: number;
  marathon_awards: number;
  charge_awards: number;
  stampede_awards: number;
  pulled_away_awards: number;
  led_since_warmup: boolean | undefined;
  last_took_lead_at: number | undefined;
  rank_at_half: number | undefined;
  last_place_ms: number;
};

export async function getHorseForHeartbeat(
  race_id: string,
  horse_id: string,
  heartbeat_token: string,
): Promise<HorseHeartbeatRecord | null> {
  const { Item } = await ddb.send(new GetCommand({
    TableName: TABLE,
    Key: horseKey(race_id, horse_id),
  }));
  if (!Item || Item.heartbeat_token !== heartbeat_token) return null;
  return {
    current_tokens: Number(Item.current_tokens ?? 0),
    scored_tokens: Item.scored_tokens === undefined ? undefined : Number(Item.scored_tokens),
    modifier_states: readModifierStates(Item),
    last_heartbeat: String(Item.last_heartbeat ?? ''),
    last_seq: Number(Item.last_seq ?? 0),
    model_tokens: Item.model_tokens as Record<ModelFamily, number> | undefined,
    ledger_base: Item.ledger_base as Record<ModelFamily, number> | undefined,
    live_xp: Number(Item.live_xp ?? 0),
    last_rank: Item.last_rank == null ? undefined : Number(Item.last_rank),
    racer_streak_ms: Number(Item.racer_streak_ms ?? 0),
    racer_awards: Number(Item.racer_awards ?? 0),
    pacesetter_streak_ms: Number(Item.pacesetter_streak_ms ?? 0),
    pacesetter_awards: Number(Item.pacesetter_awards ?? 0),
    overtake_awards: Number(Item.overtake_awards ?? 0),
    lead_take_awards: Number(Item.lead_take_awards ?? 0),
    last_stampede_at: Item.last_stampede_at == null ? undefined : Number(Item.last_stampede_at),
    was_in_last: Boolean(Item.was_in_last ?? false),
    comeback_awarded: Boolean(Item.comeback_awarded ?? false),
    last_gap_in_1st: Item.last_gap_in_1st == null ? undefined : Number(Item.last_gap_in_1st),
    last_pulled_away_at: Item.last_pulled_away_at == null ? undefined : Number(Item.last_pulled_away_at),
    recent_events: Array.isArray(Item.recent_events) ? (Item.recent_events as RecentEvent[]) : [],
    marathon_streak_ms: Number(Item.marathon_streak_ms ?? 0),
    marathon_awards: Number(Item.marathon_awards ?? 0),
    charge_awards: Number(Item.charge_awards ?? 0),
    stampede_awards: Number(Item.stampede_awards ?? 0),
    pulled_away_awards: Number(Item.pulled_away_awards ?? 0),
    led_since_warmup: Item.led_since_warmup == null ? undefined : Boolean(Item.led_since_warmup),
    last_took_lead_at: Item.last_took_lead_at == null ? undefined : Number(Item.last_took_lead_at),
    rank_at_half: Item.rank_at_half == null ? undefined : Number(Item.rank_at_half),
    last_place_ms: Number(Item.last_place_ms ?? 0),
  };
}

export async function findHorseByUser(race_id: string, user_id: string): Promise<Horse | null> {
  const horses = await listHorses(race_id);
  return horses.find(h => h.user_id === user_id) ?? null;
}

export async function rotateHeartbeatToken(
  race_id: string,
  horse_id: string,
  new_token: string,
): Promise<void> {
  await ddb.send(new UpdateCommand({
    TableName: TABLE,
    Key: horseKey(race_id, horse_id),
    UpdateExpression: 'SET heartbeat_token = :t',
    ExpressionAttributeValues: { ':t': new_token },
    ConditionExpression: 'attribute_exists(pk)',
  }));
}

export async function countHorses(race_id: string): Promise<number> {
  const { Count = 0 } = await ddb.send(new QueryCommand({
    TableName: TABLE,
    KeyConditionExpression: 'pk = :pk AND begins_with(sk, :hp)',
    ExpressionAttributeValues: {
      ':pk': `${RACE_PK_PREFIX}${race_id}`,
      ':hp': HORSE_SK_PREFIX,
    },
    Select: 'COUNT',
  }));
  return Count;
}

// Seeds scored_tokens from the row's own current_tokens on a horse's first
// heartbeat; a no-op once scored_tokens exists. A separate conditional write
// so the seed value is read server-side, atomically, under any interleaving.
async function seedScoredTokens(race_id: string, horse_id: string): Promise<void> {
  try {
    await ddb.send(new UpdateCommand({
      TableName: TABLE,
      Key: horseKey(race_id, horse_id),
      UpdateExpression: 'SET scored_tokens = current_tokens',
      ConditionExpression: 'attribute_exists(pk) AND attribute_not_exists(scored_tokens)',
    }));
  } catch (e: any) {
    if (e?.name !== 'ConditionalCheckFailedException') throw e;
  }
}

// The per-family map has to exist before its members can be incremented: a SET on
// `model_tokens.anthropic` is rejected outright when `model_tokens` itself is
// absent. Rows created before the split have no map, hence this seed.
//
// A row written before families replaced harness-named keys carries the OLD
// spelling, so the map exists but under the wrong names. Left alone, the new
// keys would be added beside the old ones and the per-family figures would stop
// summing to current_tokens. `existing` carries that row forward instead.
async function seedModelTokens(
  race_id: string,
  horse_id: string,
  existing?: Record<string, number>,
): Promise<void> {
  const seed = zeroPerFamily();
  for (const [key, family] of Object.entries(LEGACY_FAMILY_KEYS)) {
    const carried = existing?.[key];
    if (typeof carried === 'number' && Number.isFinite(carried)) seed[family] += carried;
  }
  try {
    await ddb.send(new UpdateCommand({
      TableName: TABLE,
      Key: horseKey(race_id, horse_id),
      UpdateExpression: 'SET model_tokens = :seed',
      ConditionExpression: 'attribute_exists(pk)',
      ExpressionAttributeValues: { ':seed': seed },
    }));
  } catch (e: any) {
    if (e?.name !== 'ConditionalCheckFailedException') throw e;
  }
}

export type ApplyHeartbeatDeltaInput = {
  race_id: string;
  horse_id: string;
  seq: number;
  applied: number;
  scored_applied: number;
  /** Every modifier's state after this beat. Written whole, never incremented. */
  modifier_states: ModifierStates;
  last_heartbeat: string;
  state: AchievementState;
  // This beat's applied delta split by source. Sums to `applied`, and is written
  // in the same conditional update so the split can never drift from the total.
  components: Record<ModelFamily, number>;
  // The base the NEXT beat's ledger check measures from. Written in the same
  // update as the totals so the two can never disagree. Omitted to leave it as it is.
  ledger_base?: Record<ModelFamily, number>;
  // True only on a horse's first-ever apply, or on the first apply after the
  // harness/family rename. Skips the redundant seed round-trips on later beats.
  needsSeed: boolean;
  // A pre-rename model_tokens map, carried into the renamed one when seeding.
  legacyModelTokens?: Record<string, number>;
  // Set only when this beat produced something; stamps the presence span.
  scored_at?: string;
};

// Atomic, idempotent heartbeat apply. Adds `applied` to current_tokens and
// advances last_seq ONLY when the incoming seq is newer. Returns false (no
// mutation) for a duplicate/out-of-order seq.
export async function applyHeartbeatDelta(input: ApplyHeartbeatDeltaInput): Promise<boolean> {
  const { race_id, horse_id, seq, applied, scored_applied, modifier_states, last_heartbeat, state, components, ledger_base, needsSeed, legacyModelTokens, scored_at } = input;
  if (needsSeed) await Promise.all([seedScoredTokens(race_id, horse_id), seedModelTokens(race_id, horse_id, legacyModelTokens)]);

  const eav: Record<string, unknown> = {
    ':seq': seq,
    ':applied': applied,
    ':h': last_heartbeat,
    ':lx': state.live_xp,
    ':lr': state.last_rank ?? null,
    ':rs': state.racer_streak_ms,
    ':ra': state.racer_awards,
    ':ps': state.pacesetter_streak_ms,
    ':pa': state.pacesetter_awards,
    ':oa': state.overtake_awards,
    ':lta': state.lead_take_awards,
    ':wil': state.was_in_last,
    ':ca': state.comeback_awarded,
    ':re': state.recent_events,
    ':mst': state.marathon_streak_ms,
    ':ma': state.marathon_awards,
    ':cha': state.charge_awards,
    ':sta': state.stampede_awards,
    ':pwaw': state.pulled_away_awards,
    ':lpm': state.last_place_ms ?? 0,
  };
  const setParts = [
    'last_seq = :seq', 'last_heartbeat = :h', 'live_xp = :lx',
    'last_rank = :lr', 'racer_streak_ms = :rs', 'racer_awards = :ra',
    'pacesetter_streak_ms = :ps', 'pacesetter_awards = :pa',
    'overtake_awards = :oa', 'lead_take_awards = :lta',
    'was_in_last = :wil', 'comeback_awarded = :ca',
    'recent_events = :re',
    'marathon_streak_ms = :mst', 'marathon_awards = :ma', 'charge_awards = :cha',
    'stampede_awards = :sta', 'pulled_away_awards = :pwaw', 'last_place_ms = :lpm',
  ];
  const removeParts: string[] = [];
  const addParts = ['current_tokens :applied', 'scored_tokens :sapplied'];
  eav[':sapplied'] = scored_applied;
  if (ledger_base) {
    setParts.push('ledger_base = :lb');
    eav[':lb'] = ledger_base;
  }

  // ADD is documented as top-level only, so the nested counters use arithmetic.
  // DynamoDB Local accepts `ADD model_tokens.claude` but the real service does
  // not — using it would pass the suite here and fail on deploy.
  const ean: Record<string, string> = {};
  for (const key of MODEL_FAMILIES) {
    setParts.push(`model_tokens.#m_${key} = if_not_exists(model_tokens.#m_${key}, :zero) + :mt_${key}`);
    ean[`#m_${key}`] = key;
    eav[`:mt_${key}`] = components[key];
  }
  eav[':zero'] = 0;

  if (state.last_stampede_at !== undefined) {
    setParts.push('last_stampede_at = :sa');
    eav[':sa'] = state.last_stampede_at;
  }
  if (state.last_pulled_away_at !== undefined) {
    setParts.push('last_pulled_away_at = :pwa');
    eav[':pwa'] = state.last_pulled_away_at;
  }
  if (state.led_since_warmup !== undefined) {
    setParts.push('led_since_warmup = :lsw');
    eav[':lsw'] = state.led_since_warmup;
  }
  if (state.last_took_lead_at !== undefined) {
    setParts.push('last_took_lead_at = :ltl');
    eav[':ltl'] = state.last_took_lead_at;
  }
  if (state.rank_at_half !== undefined) {
    setParts.push('rank_at_half = :rah');
    eav[':rah'] = state.rank_at_half;
  }
  if (state.last_gap_in_1st !== undefined) {
    setParts.push('last_gap_in_1st = :g');
    eav[':g'] = state.last_gap_in_1st;
  } else {
    removeParts.push('last_gap_in_1st');
  }
  // Written whole rather than per-member: a modifier owns its whole bag, so
  // there is no counter to increment and no parent map to seed first.
  if (Object.keys(modifier_states).length > 0) {
    setParts.push('modifier_states = :ms');
    eav[':ms'] = modifier_states;
  }
  if (scored_at !== undefined) {
    setParts.push('first_scored_at = if_not_exists(first_scored_at, :sat)', 'last_scored_at = :sat');
    eav[':sat'] = scored_at;
  }

  const updateExpression =
    'SET ' + setParts.join(', ') +
    ' ADD ' + addParts.join(', ') +
    (removeParts.length > 0 ? ' REMOVE ' + removeParts.join(', ') : '');

  try {
    await ddb.send(new UpdateCommand({
      TableName: TABLE,
      Key: horseKey(race_id, horse_id),
      UpdateExpression: updateExpression,
      ConditionExpression:
        'attribute_exists(pk) AND (attribute_not_exists(last_seq) OR last_seq < :seq)',
      ExpressionAttributeNames: ean,
      ExpressionAttributeValues: eav,
    }));
    return true;
  } catch (e: any) {
    if (e?.name === 'ConditionalCheckFailedException') return false;
    throw e;
  }
}

function pickHorse(item: Record<string, any>): Horse {
  const horse_id = parseHorseId(item.sk);
  if (!horse_id) throw new Error(`not a horse item: ${item.sk}`);
  const { pk: _pk, sk: _sk, heartbeat_token: _hb, stamina: _stam, ledger_base: _lb, ...rest } = item;
  const modifier_states = readModifierStates(item);
  return { ...rest, horse_id, ...(modifier_states ? { modifier_states } : {}) } as Horse;
}

/**
 * A row's modifier state, hydrating the flat `stamina` attribute that rows
 * written before the map still carry. The map wins where both exist, so a row
 * mid-conversion never reads back the older of its two values.
 */
function readModifierStates(item: Record<string, any>): ModifierStates | undefined {
  const stored = item.modifier_states as ModifierStates | undefined;
  if (stored && Object.keys(stored).length > 0) return stored;
  const level = item.stamina;
  return typeof level === 'number' ? { stamina: { level } } : undefined;
}
