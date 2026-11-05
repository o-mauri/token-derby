import type { HorseColors } from '@token-derby/shared';

export type MarketKey = 'win' | 'podium' | 'division' | 'divisionPodium';

export type BoardHorse = {
  horse_id: string; name: string; colors: HorseColors;
  division?: number; jockey?: string; banked?: number; rank?: number; joined: boolean;
};

export type MarketRunner = { horse: BoardHorse; price: number; lead: boolean };

export type MarketRow = {
  id: string; name: string; runnerCount: number; market: MarketKey;
  division: number | null; runners: MarketRunner[];
};

export type MarketSection = { heading: string; runnerCount: number | null; rows: MarketRow[] };

export type ChartLine = { horse: BoardHorse; colour: string; points: { bucket: number; price: number }[] };

export type PanelView =
  // Every joined runner in win order, with a line each in the same order.
  | { kind: 'live' | 'final'; code: string; runners: MarketRunner[]; lines: ChartLine[] }
  | { kind: 'opens-in'; code: string; seconds: number }
  | { kind: 'no-history'; code: string }
  | { kind: 'next'; startsAt: string | null };
