// Sample market data for the market component tests and stories (the v1 preview horses).
import type { HorseColors, MarketPrice, MarketSnapshot } from '@token-derby/shared';
import { buildSections, chartLines, findRow, rankedJoined } from './logic';
import type { BoardHorse, ChartLine, MarketRow, MarketRunner, MarketSection } from './models';

const colors = (body: string, mane = '#1a1a1a'): HorseColors => ({ body, mane, tail: mane, saddle: '#333333' });

export const DIVISION_NAMES = ['Premier', 'Contenders', 'Rookies'];

export const HORSES: BoardHorse[] = [
  { horse_id: 'h1', name: 's2d2', colors: colors('#C8102E'), division: 1, jockey: 'Guiom', banked: 34_300_000, rank: 1, joined: true },
  { horse_id: 'h2', name: 'death_to_tokens', colors: colors('#0F6E6E'), division: 1, jockey: 'Will', banked: 11_300_000, rank: 4, joined: true },
  { horse_id: 'h3', name: 'Clop Clip Seven', colors: colors('#B8860B'), division: 1, jockey: 'Omar', banked: 11_400_000, rank: 3, joined: true },
  { horse_id: 'h4', name: 'oh, claude!', colors: colors('#6A4C93', '#f5e9d3'), division: 1, jockey: 'Stu', banked: 12_400_000, rank: 2, joined: true },
  { horse_id: 'h5', name: 'Shadow Knight', colors: colors('#1F7A8C'), division: 2, jockey: 'Shourya', banked: 9_000_000, rank: 5, joined: true },
  { horse_id: 'h6', name: 'Sunny J', colors: colors('#C05621'), division: 2, jockey: 'Joe', banked: 8_600_000, rank: 6, joined: true },
  { horse_id: 'h7', name: 'Glue Factory', colors: colors('#5F8D4E'), division: 2, jockey: 'Gordon', banked: 7_500_000, rank: 7, joined: true },
  { horse_id: 'h8', name: 'Sanic', colors: colors('#8E7CC3'), division: 3, jockey: 'JM', banked: 3_100_000, rank: 8, joined: true },
  { horse_id: 'nj', name: 'Late Arrival', colors: colors('#6A4C93'), jockey: 'Kit', joined: false },
];

export const PRICES: MarketPrice[] = [
  { horse_id: 'h1', joined: true, win: 0.40, podium: 0.85, division: 0.55, divisionPodium: 0.98 },
  { horse_id: 'h2', joined: true, win: 0.20, podium: 0.65, division: 0.25, divisionPodium: 0.92 },
  { horse_id: 'h3', joined: true, win: 0.10, podium: 0.45, division: 0.12, divisionPodium: 0.78 },
  { horse_id: 'h4', joined: true, win: 0.05, podium: 0.25, division: 0.08, divisionPodium: 0.55 },
  { horse_id: 'h5', joined: true, win: 0.12, podium: 0.40, division: 0.55, divisionPodium: 1.00 },
  { horse_id: 'h6', joined: true, win: 0.08, podium: 0.25, division: 0.35, divisionPodium: 1.00 },
  { horse_id: 'h7', joined: true, win: 0.03, podium: 0.10, division: 0.10, divisionPodium: 1.00 },
  { horse_id: 'h8', joined: true, win: 0.02, podium: 0.05, division: 1.00, divisionPodium: 1.00 },
  { horse_id: 'nj', joined: false, win: 0.07, podium: 0.30, division: null, divisionPodium: null },
];

export const SECTIONS: MarketSection[] = buildSections(HORSES, PRICES, DIVISION_NAMES, false);
export const SECTIONS_WITH_NOT_JOINED: MarketSection[] = buildSections(HORSES, PRICES, DIVISION_NAMES, true);
export const WIN_ROW: MarketRow = findRow(SECTIONS, 'win')!;
export const WIN_ROW_WITH_NOT_JOINED: MarketRow = findRow(SECTIONS_WITH_NOT_JOINED, 'win')!;

// 09:00 on race day, in whole minutes (a snapshot's bucket).
const START_BUCKET = Math.floor(Date.UTC(2026, 10, 5, 9, 0) / 60_000);
const STEP_MIN = 5;
const COUNT = 30;
// Where each horse's win price starts; it drifts to its PRICES value by the last snapshot.
const OPENING: Record<string, number> = { h1: 0.22, h2: 0.24, h3: 0.14, h4: 0.02, h5: 0.15, h6: 0.1, h7: 0.08, h8: 0.05 };
// oh, claude! joins a third of the way in, so its line starts partway across.
const LATE: Record<string, number> = { h4: 10 };

export const HISTORY: MarketSnapshot[] = Array.from({ length: COUNT }, (_, i) => {
  const bucket = START_BUCKET + i * STEP_MIN;
  const t = i / (COUNT - 1);
  const prices = PRICES.filter((p) => p.joined && i >= (LATE[p.horse_id] ?? 0)).map((p) => {
    const wobble = i === COUNT - 1 ? 0 : Math.sin(i * 0.6 + p.horse_id.charCodeAt(1)) * 0.02;
    return { ...p, win: Math.max(0.005, OPENING[p.horse_id]! + (p.win - OPENING[p.horse_id]!) * t + wobble) };
  });
  return { race_id: 'preview', bucket, computed_at: new Date(bucket * 60_000).toISOString(), not_joined: [], prices };
});

export const WIN_LINES: ChartLine[] = chartLines(HISTORY, WIN_ROW.runners, 'win');
export const RANKED: MarketRunner[] = rankedJoined(HORSES, PRICES);
export const RANKED_LINES: ChartLine[] = chartLines(HISTORY, RANKED, 'win');

export const runnerOf = (id: string): MarketRunner => WIN_ROW_WITH_NOT_JOINED.runners.find((r) => r.horse.horse_id === id)!;
