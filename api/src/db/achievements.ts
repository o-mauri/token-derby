import { BatchWriteCommand, DeleteCommand, GetCommand, PutCommand, QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { achievementById, type AchievementGrant, type AchievementId } from '@token-derby/shared';
import { ddb, TABLE } from './client.js';
import { achievementKey, achievementStatsKey, ACHIEVEMENT_SK_PREFIX, USER_PK_PREFIX } from './keys.js';

export type AchStats = {
  races: number;
  wins: number;
  podiums: number;
  tokens: number;
  win_streak: number;
  podium_streak: number;
  league_fixtures: number;
  nemesis_user_id: string | null;
  nemesis_run: number;
  version: number;
};

const MAX_STATS_ATTEMPTS = 5;

function emptyStats(): AchStats {
  return {
    races: 0, wins: 0, podiums: 0, tokens: 0, win_streak: 0, podium_streak: 0,
    league_fixtures: 0, nemesis_user_id: null, nemesis_run: 0, version: 0,
  };
}

function isConditionFailure(e: any): boolean {
  return e?.name === 'ConditionalCheckFailedException';
}

export async function getAchStats(user_id: string): Promise<AchStats> {
  const { Item } = await ddb.send(new GetCommand({ TableName: TABLE, Key: achievementStatsKey(user_id) }));
  if (!Item) return emptyStats();
  const { pk: _pk, sk: _sk, ...rest } = Item;
  return { ...emptyStats(), ...rest } as AchStats;
}

// Back to zero: with no row, reads return empty stats and the next write starts fresh.
export async function resetAchStats(user_id: string): Promise<void> {
  await ddb.send(new DeleteCommand({ TableName: TABLE, Key: achievementStatsKey(user_id) }));
}

// Optimistic read-modify-write on `version`; retries when another writer wins.
export async function updateAchStats(user_id: string, fn: (s: AchStats) => AchStats): Promise<AchStats> {
  for (let attempt = 0; attempt < MAX_STATS_ATTEMPTS; attempt++) {
    const current = await getAchStats(user_id);
    const next: AchStats = { ...fn(current), version: current.version + 1 };
    try {
      await ddb.send(new PutCommand({
        TableName: TABLE,
        Item: { ...achievementStatsKey(user_id), ...next },
        ConditionExpression: 'attribute_not_exists(pk) OR version = :v',
        ExpressionAttributeValues: { ':v': current.version },
      }));
      return next;
    } catch (e: any) {
      if (!isConditionFailure(e)) throw e;
    }
  }
  throw new Error(`updateAchStats: version conflict persisted after ${MAX_STATS_ATTEMPTS} attempts`);
}

// 'first' when the user had none before, 'again' when a repeatable's count grew,
// false when a one-off is already held.
export async function grantAchievement(
  user_id: string,
  id: AchievementId,
  count: number,
  at: string,
  race_id?: string,
): Promise<'first' | 'again' | false> {
  const key = achievementKey(user_id, id);
  if (!achievementById(id).repeatable) {
    try {
      await ddb.send(new PutCommand({
        TableName: TABLE,
        Item: { ...key, id, count, first_at: at, last_at: at },
        ConditionExpression: 'attribute_not_exists(pk)',
      }));
      return 'first';
    } catch (e: any) {
      if (isConditionFailure(e)) return false;
      throw e;
    }
  }
  const res = await ddb.send(new UpdateCommand({
    TableName: TABLE,
    Key: key,
    ReturnValues: 'UPDATED_OLD',
    UpdateExpression: `SET last_at = :at, first_at = if_not_exists(first_at, :at), id = :id${race_id ? ', last_race_id = :r' : ''} ADD #c :n`,
    ExpressionAttributeNames: { '#c': 'count' },
    ExpressionAttributeValues: { ':at': at, ':id': id, ':n': count, ...(race_id ? { ':r': race_id } : {}) },
  }));
  return res.Attributes?.count ? 'again' : 'first';
}

export async function listAchievementGrants(user_id: string): Promise<AchievementGrant[]> {
  const { Items = [] } = await ddb.send(new QueryCommand({
    TableName: TABLE,
    KeyConditionExpression: 'pk = :pk AND begins_with(sk, :sk)',
    ExpressionAttributeValues: { ':pk': `${USER_PK_PREFIX}${user_id}`, ':sk': ACHIEVEMENT_SK_PREFIX },
  }));
  return Items.map((it) => ({ id: it.id, count: it.count, first_at: it.first_at, last_at: it.last_at }));
}

export async function deleteAllAchievements(user_id: string): Promise<void> {
  const { Items = [] } = await ddb.send(new QueryCommand({
    TableName: TABLE,
    KeyConditionExpression: 'pk = :pk AND begins_with(sk, :sk)',
    ExpressionAttributeValues: { ':pk': `${USER_PK_PREFIX}${user_id}`, ':sk': ACHIEVEMENT_SK_PREFIX },
    ProjectionExpression: 'pk, sk',
  }));
  for (let i = 0; i < Items.length; i += 25) {
    let batch = Items.slice(i, i + 25).map((it) => ({ DeleteRequest: { Key: { pk: it.pk, sk: it.sk } } }));
    while (batch.length) {
      const res = await ddb.send(new BatchWriteCommand({ RequestItems: { [TABLE]: batch } }));
      batch = (res.UnprocessedItems?.[TABLE] ?? []) as typeof batch;
    }
  }
}
