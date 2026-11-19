import { achievementById, type AchievementId } from '@token-derby/shared';
import { grantAchievement } from '../db/achievements.js';
import { awardHorseXp } from '../db/stable.js';

export type ApplyGrantsInput = {
  user_id: string;
  stable_horse_id: string | null;
  grants: Partial<Record<AchievementId, number>>;
  at: string;
  race_id?: string;
  pay_xp: boolean;
};

// Records each grant; XP is paid only for landed, non-paid_in_race defs.
export async function applyGrants(input: ApplyGrantsInput): Promise<AchievementId[]> {
  const { user_id, stable_horse_id, grants, at, race_id, pay_xp } = input;
  const landed: AchievementId[] = [];
  for (const [id, count] of Object.entries(grants) as [AchievementId, number | undefined][]) {
    if (!count) continue;
    const ok = await grantAchievement(user_id, id, count, at, race_id);
    if (!ok) continue;
    landed.push(id);
    const def = achievementById(id);
    if (pay_xp && stable_horse_id && def.xp > 0 && !def.paid_in_race) {
      await awardHorseXp(user_id, stable_horse_id, def.xp * count);
    }
  }
  return landed;
}
