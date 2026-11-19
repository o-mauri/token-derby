import type { BadgeItem, LatestItem } from './models';

const base = { repeatable: false, locked: false, dateLabel: null, progressPct: null, note: null, count: 1 } as const;

/** Sample items for specs and stories. */
export const SAMPLE_FAMILY: BadgeItem[] = [
  { ...base, id: 'wins-1', scene: 'family-wins', ring: 'tier', tier: 'bronze', name: 'First Win', description: 'Won 1 valid race', xpLabel: '+25 XP', dateLabel: '3 Oct 2026' },
  { ...base, id: 'wins-5', scene: 'family-wins', ring: 'tier', tier: 'silver', name: 'Contender', description: 'Won 5 valid races', xpLabel: '+50 XP', dateLabel: '20 Oct 2026' },
  { ...base, id: 'wins-25', scene: 'family-wins', ring: 'tier', tier: 'gold', name: 'Serial Winner', description: 'Won 25 valid races', xpLabel: '+125 XP', dateLabel: '2 Nov 2026' },
  { ...base, id: 'wins-50', scene: 'family-wins', ring: 'tier', tier: 'platinum', name: 'Dominator', description: 'Won 50 valid races', xpLabel: '+250 XP', locked: true, progressPct: 62, count: 0 },
  { ...base, id: 'wins-100', scene: 'family-wins', ring: 'tier', tier: 'legendary', name: 'Legend', description: 'Won 100 valid races', xpLabel: '+500 XP', locked: true, progressPct: 31, count: 0 },
];

export const SAMPLE_GRID: BadgeItem[] = [
  { ...base, id: 'stampede', scene: 'stampede', ring: 'repeat', repeatable: true, name: 'Stampede!', description: 'Gained 70,000+ tokens in a single minute', xpLabel: '+2 XP each', dateLabel: 'last 17 Nov 2026', count: 12 },
  { ...base, id: 'marathon', scene: 'marathon', ring: 'repeat', repeatable: true, name: 'Marathon', description: 'Raced 4 hours straight', xpLabel: '+15 XP each', locked: true, note: 'Not yet earned', count: 0 },
  { ...base, id: 'top-flight', scene: 'top-flight', ring: 'league', name: 'Top Flight', description: 'Reached division 1', xpLabel: '+100 XP', dateLabel: '11 Nov 2026' },
  { ...base, id: 'the-hare', scene: 'question', ring: 'secret', name: '???', description: 'Keep racing to find it', xpLabel: '+? XP', locked: true, count: 0 },
];

export const SAMPLE_LATEST: LatestItem[] = [
  { id: 'stampede', scene: 'stampede', ring: 'repeat', name: 'Stampede!', kind: 'In-race', date: '17 Nov 2026', count: 12, repeatable: true },
  { id: 'races-500', scene: 'family-races', ring: 'tier', tier: 'legendary', name: 'Iron Horse', kind: 'Races · legendary', date: '16 Nov 2026', count: 1, repeatable: false },
  { id: 'podiums-50', scene: 'family-podiums', ring: 'tier', tier: 'gold', name: 'Podium Fixture', kind: 'Podiums · gold', date: '15 Nov 2026', count: 1, repeatable: false },
  { id: 'wooden-spoon', scene: 'wooden-spoon', ring: 'repeat', name: 'Wooden Spoon', kind: 'Race result', date: '12 Nov 2026', count: 3, repeatable: true },
  { id: 'ghost-horse', scene: 'ghost-horse', ring: 'secret', name: 'Ghost Horse', kind: 'Secret', date: '2 Nov 2026', count: 2, repeatable: true },
];
