import { PutCommand, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from './client.js';
import { orgLeagueSeasonResultKey } from './keys.js';
import type { LeagueSeasonResult } from '@token-derby/shared';

export async function putSeasonResultIfAbsent(result: LeagueSeasonResult): Promise<void> {
  try {
    await ddb.send(new PutCommand({
      TableName: TABLE,
      Item: { ...orgLeagueSeasonResultKey(result.org_id, result.season), ...result },
      ConditionExpression: 'attribute_not_exists(pk)',
    }));
  } catch (e: any) {
    if (e?.name !== 'ConditionalCheckFailedException') throw e;
  }
}

export async function getSeasonResult(org_id: string, season: number): Promise<LeagueSeasonResult | null> {
  const { Item } = await ddb.send(new GetCommand({ TableName: TABLE, Key: orgLeagueSeasonResultKey(org_id, season) }));
  if (!Item) return null;
  const { pk: _pk, sk: _sk, ...rest } = Item;
  return rest as LeagueSeasonResult;
}

// Per-user set-once marker: true only for the first caller for that user.
export async function tryMarkUserAchievementsRecorded(org_id: string, season: number, user_id: string): Promise<boolean> {
  try {
    await ddb.send(new UpdateCommand({
      TableName: TABLE,
      Key: orgLeagueSeasonResultKey(org_id, season),
      UpdateExpression: 'ADD achievements_recorded_users :u',
      ConditionExpression: 'attribute_exists(pk) AND NOT contains(achievements_recorded_users, :id)',
      ExpressionAttributeValues: { ':u': new Set([user_id]), ':id': user_id },
    }));
    return true;
  } catch (e: any) {
    if (e?.name === 'ConditionalCheckFailedException') return false;
    throw e;
  }
}

export async function unmarkUserAchievementsRecorded(org_id: string, season: number, user_id: string): Promise<void> {
  await ddb.send(new UpdateCommand({
    TableName: TABLE,
    Key: orgLeagueSeasonResultKey(org_id, season),
    UpdateExpression: 'DELETE achievements_recorded_users :u',
    ExpressionAttributeValues: { ':u': new Set([user_id]) },
  }));
}
