import { ACHIEVEMENTS, hatById, type AchievementId, type StableHorse } from '@token-derby/shared';
import { listAchievementGrants } from '../db/achievements.js';
import { listStableHorses } from '../db/stable.js';
import { applyGrants } from './apply.js';

const FINDS: Record<string, AchievementId> = {
  rare: 'rare-find', epic: 'epic-find', legendary: 'legendary-find',
};

// One-off hat grants from the current stable; ids in `held` are never re-granted.
export function hatGrants(
  stable: StableHorse[], held: Set<AchievementId>,
): Partial<Record<AchievementId, number>> {
  const hats = stable.flatMap((h) => h.hats ?? []);
  const out: Partial<Record<AchievementId, number>> = {};
  for (const a of ACHIEVEMENTS) {
    if (a.family === 'hats' && a.target !== undefined && hats.length >= a.target && !held.has(a.id)) {
      out[a.id] = 1;
    }
  }
  for (const c of hats) {
    const id = FINDS[hatById(c.id)?.rarity ?? ''];
    if (id && !held.has(id)) out[id] = 1;
  }
  return out;
}

// Loads the stable and held grants, then records any newly earned hat achievements.
export async function recordHatAchievements(
  user_id: string, receiving_stable_horse_id: string | null,
  opts: { pay_xp: boolean; grantFilter?: (id: AchievementId) => boolean },
): Promise<void> {
  const [stable, grants] = await Promise.all([listStableHorses(user_id), listAchievementGrants(user_id)]);
  const held = new Set(grants.map((g) => g.id as AchievementId));
  const keep = opts.grantFilter ?? (() => true);
  const earned = Object.entries(hatGrants(stable, held)).filter(([id]) => keep(id as AchievementId));
  await applyGrants({
    user_id, stable_horse_id: receiving_stable_horse_id, grants: Object.fromEntries(earned),
    at: new Date().toISOString(), pay_xp: opts.pay_xp,
  });
}
