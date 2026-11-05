import { GetCommand, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from './client.js';
import { RACE_PK_PREFIX } from './keys.js';
import type { MarketSnapshot } from '@token-derby/shared';

export const HISTORY_INTERVAL_MIN = 5;
export const HISTORY_RETENTION_MS = 14 * 24 * 60 * 60 * 1000;

// Current snapshot: overwritten every minute, read with a GetItem on the hot path.
// History: appended every HISTORY_INTERVAL_MIN, queried by prefix. Separate sk
// namespaces keep the hot-path read a GetItem and "current" unambiguous.
const CURRENT_SK = 'MARKETS';
const HISTORY_PREFIX = 'MARKETS#';
const historySk = (bucket: number): string => HISTORY_PREFIX + String(bucket).padStart(12, '0');

export async function getSnapshot(race_id: string): Promise<MarketSnapshot | null> {
  const { Item } = await ddb.send(new GetCommand({
    TableName: TABLE,
    Key: { pk: `${RACE_PK_PREFIX}${race_id}`, sk: CURRENT_SK },
  }));
  if (!Item) return null;
  const { pk: _pk, sk: _sk, ...rest } = Item;
  return rest as MarketSnapshot;
}

export async function putSnapshot(snap: MarketSnapshot): Promise<void> {
  await ddb.send(new PutCommand({
    TableName: TABLE,
    Item: { pk: `${RACE_PK_PREFIX}${snap.race_id}`, sk: CURRENT_SK, ...snap },
  }));
}

// History rows carry a `ttl` in epoch SECONDS (DynamoDB TTL's required unit),
// set to the snapshot's own computed_at instant plus the retention window —
// a ms value here would silently never expire.
export async function appendHistory(snap: MarketSnapshot, ttlMs: number): Promise<void> {
  await ddb.send(new PutCommand({
    TableName: TABLE,
    Item: {
      pk: `${RACE_PK_PREFIX}${snap.race_id}`,
      sk: historySk(snap.bucket),
      ttl: Math.floor((snap.bucket * 60_000 + ttlMs) / 1000),
      ...snap,
    },
  }));
}

export async function hasHistoryAt(race_id: string, bucket: number): Promise<boolean> {
  const { Item } = await ddb.send(new GetCommand({
    TableName: TABLE,
    Key: { pk: `${RACE_PK_PREFIX}${race_id}`, sk: historySk(bucket) },
    ProjectionExpression: 'pk',
  }));
  return Boolean(Item);
}

// Zero-padded bucket in the sort key is what makes begins_with return
// chronological order — without it, bucket 100 sorts after bucket 1000.
export async function listHistory(race_id: string): Promise<MarketSnapshot[]> {
  const out: MarketSnapshot[] = [];
  let ExclusiveStartKey: Record<string, any> | undefined;
  do {
    const page = await ddb.send(new QueryCommand({
      TableName: TABLE,
      KeyConditionExpression: 'pk = :pk AND begins_with(sk, :sk)',
      ExpressionAttributeValues: {
        ':pk': `${RACE_PK_PREFIX}${race_id}`,
        ':sk': HISTORY_PREFIX,
      },
      ExclusiveStartKey,
    }));
    for (const it of page.Items ?? []) {
      const { pk: _pk, sk: _sk, ttl: _ttl, ...rest } = it;
      out.push(rest as MarketSnapshot);
    }
    ExclusiveStartKey = page.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return out;
}
