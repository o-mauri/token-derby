import type { AchievementRing, Tier } from '@token-derby/shared';

/** One badge on the achievements page, already labelled for display. */
export type BadgeItem = {
  readonly id: string;
  readonly scene: string;
  readonly ring: AchievementRing;
  readonly tier?: Tier;
  readonly locked: boolean;
  readonly repeatable: boolean;
  readonly name: string;
  readonly description: string;
  readonly xpLabel: string;
  /** Earned only: "17 Nov 2026", or "last 17 Nov 2026" for repeatables. */
  readonly dateLabel: string | null;
  /** Locked family steps only: how close you are, 0–99. */
  readonly progressPct: number | null;
  /** Locked and neither of the above: "Not yet earned", or null. */
  readonly note: string | null;
  readonly count: number;
};

/** One row of the paddock's latest-achievements list. */
export type LatestItem = {
  readonly id: string;
  readonly scene: string;
  readonly ring: AchievementRing;
  readonly tier?: Tier;
  readonly name: string;
  /** "Races · legendary", "In-race", "Race result", … */
  readonly kind: string;
  readonly date: string;
  /** Times earned; shown as ×N on repeatables from ×2. */
  readonly count: number;
  readonly repeatable: boolean;
};
