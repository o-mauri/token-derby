import type { AchievementId } from './registry.js';

export type Tier = 'bronze' | 'silver' | 'gold' | 'platinum' | 'legendary';
export type AchievementSection = 'career' | 'in-race' | 'results' | 'league' | 'secret';
export type AchievementTrigger = 'race-finish' | 'league-rollover' | 'hat-gained';
export type AchievementFamily = 'races' | 'wins' | 'podiums' | 'tokens' | 'hats';
export type AchievementRing = 'tier' | 'repeat' | 'league' | 'secret';

// Shape every registry entry satisfies, before ids are narrowed to a union.
export type AchievementDefBase = {
  id: string;
  name?: string;
  description?: string;
  scene: string;
  ring: AchievementRing;
  tier?: Tier;
  family?: AchievementFamily;
  target?: number;
  section: AchievementSection;
  repeatable: boolean;
  secret: boolean;
  xp: number;
  trigger: AchievementTrigger;
  backfill: boolean;
  // Paid live through live_xp during the race, so the registry grant pays no XP again.
  paid_in_race?: boolean;
};

export type AchievementDef = Omit<AchievementDefBase, 'id'> & { id: AchievementId };

export type AchievementGrant = {
  id: AchievementId;
  count: number;
  first_at: string;
  last_at: string;
};

export type AchievementProgress = Record<AchievementFamily, number>;

export type GetAchievementsResponse = {
  grants: AchievementGrant[];
  secrets: { id: AchievementId; name: string; description: string }[];
  progress: AchievementProgress;
  hidden_secrets: number;
};
