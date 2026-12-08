import type { AchievementDef, AchievementFamily, AchievementGrant, AchievementSection, GetAchievementsResponse } from '@token-derby/shared';
import { ACHIEVEMENTS } from '@token-derby/shared';
import type { BadgeItem, LatestItem } from '@token-derby/ui';

export type FamilyRow = { family: AchievementFamily; label: string; steps: BadgeItem[] };
export type SectionRow = { id: AchievementSection; label: string; items: BadgeItem[] };
export type AchievementsModel = {
  unlocked: number;
  total: number;
  hiddenSecrets: number;
  latest: LatestItem[];
  families: FamilyRow[];
  sections: SectionRow[];
};

const FAMILIES: [AchievementFamily, string][] = [['races', 'Races'], ['wins', 'Wins'], ['podiums', 'Podiums'], ['tokens', 'Tokens'], ['hats', 'Hats']];
const SECTIONS: [AchievementSection, string][] = [['career', 'Career'], ['in-race', 'In-race'], ['results', 'Race results'], ['league', 'League'], ['secret', 'Secret']];
const KIND: Record<AchievementSection, string> = { career: 'Career', 'in-race': 'In-race', results: 'Race result', league: 'League', secret: 'Secret' };
const LATEST = 5;

const day = (at: string) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const familyLabel = (f: AchievementFamily) => FAMILIES.find(([id]) => id === f)![1];

/** Turns the achievements response into what the paddock panel and the full page show. */
export function achievementsModel(res: GetAchievementsResponse): AchievementsModel {
  const grants = new Map<string, AchievementGrant>(res.grants.map((g) => [g.id, g]));
  const secrets = new Map(res.secrets.map((s) => [s.id, s]));
  const order = new Map(ACHIEVEMENTS.map((a, i) => [a.id as string, i]));

  const badge = (def: AchievementDef): BadgeItem => {
    const grant = grants.get(def.id);
    const hidden = def.secret && !grant;
    const found = secrets.get(def.id);
    const target = def.family && def.target ? def.target : null;
    return {
      id: def.id,
      scene: hidden ? 'question' : def.scene,
      ring: def.ring,
      ...(def.tier ? { tier: def.tier } : {}),
      locked: !grant,
      repeatable: def.repeatable,
      name: hidden ? '???' : (found?.name ?? def.name ?? def.id),
      description: hidden ? 'Keep racing to find it' : (found?.description ?? def.description ?? ''),
      xpLabel: hidden ? '+? XP' : `+${def.xp} XP${def.repeatable && def.paid_in_race ? ' each' : ''}`,
      dateLabel: grant ? `${def.repeatable ? 'last ' : ''}${day(grant.last_at)}` : null,
      progressPct: !grant && target && def.family ? Math.min(99, Math.floor((res.progress[def.family] / target) * 100)) : null,
      note: !grant && !target && !hidden ? 'Not yet earned' : null,
      count: grant?.count ?? 0,
    };
  };

  const known = ACHIEVEMENTS.filter((a) => grants.has(a.id));
  const latest = [...known]
    .sort((a, b) => grants.get(b.id)!.last_at.localeCompare(grants.get(a.id)!.last_at) || order.get(a.id)! - order.get(b.id)!)
    .slice(0, LATEST)
    .map((def): LatestItem => {
      const item = badge(def);
      return {
        id: def.id, scene: item.scene, ring: def.ring, ...(def.tier ? { tier: def.tier } : {}), name: item.name,
        kind: def.family && def.tier ? `${familyLabel(def.family)} · ${def.tier}` : KIND[def.section],
        date: day(grants.get(def.id)!.last_at), count: item.count, repeatable: def.repeatable,
      };
    });

  return {
    unlocked: known.length,
    total: ACHIEVEMENTS.length,
    hiddenSecrets: res.hidden_secrets,
    latest,
    families: FAMILIES.map(([family, label]) => ({ family, label, steps: ACHIEVEMENTS.filter((a) => a.family === family).map(badge) })),
    sections: SECTIONS.map(([id, label]) => ({ id, label, items: ACHIEVEMENTS.filter((a) => a.section === id && !a.family).map(badge) })),
  };
}
