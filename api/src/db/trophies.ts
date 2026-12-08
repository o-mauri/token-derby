import { PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import type { Trophy } from '@token-derby/shared';
import { ddb, TABLE } from './client.js';
import { divisionTrophyKey, raceTrophyKey, seasonTrophyKey, TROPHY_SK_PREFIX, USER_PK_PREFIX } from './keys.js';

export function trophyKey(user_id: string, t: Trophy) {
  if (t.kind === 'race') return raceTrophyKey(user_id, t.race_id!);
  if (t.kind === 'division') return divisionTrophyKey(user_id, t.race_id!);
  return seasonTrophyKey(user_id, t.org_id, t.season, t.division!);
}

// Returns false when the trophy was already held, so reruns are no-ops.
export async function putTrophyIfAbsent(user_id: string, trophy: Trophy): Promise<boolean> {
  try {
    await ddb.send(new PutCommand({
      TableName: TABLE,
      Item: { ...trophyKey(user_id, trophy), ...trophy },
      ConditionExpression: 'attribute_not_exists(pk)',
    }));
    return true;
  } catch (e: any) {
    if (e?.name === 'ConditionalCheckFailedException') return false;
    throw e;
  }
}

export async function listTrophies(user_id: string): Promise<Trophy[]> {
  const items: Record<string, any>[] = [];
  let ExclusiveStartKey: Record<string, any> | undefined;
  do {
    const res = await ddb.send(new QueryCommand({
      TableName: TABLE,
      KeyConditionExpression: 'pk = :pk AND begins_with(sk, :sk)',
      ExpressionAttributeValues: { ':pk': `${USER_PK_PREFIX}${user_id}`, ':sk': TROPHY_SK_PREFIX },
      ExclusiveStartKey,
    }));
    items.push(...(res.Items ?? []));
    ExclusiveStartKey = res.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return items
    .map(({ pk: _pk, sk: _sk, ...t }) => t as Trophy)
    .sort((a, b) => b.at.localeCompare(a.at));
}
