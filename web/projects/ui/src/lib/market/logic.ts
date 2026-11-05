import { toPrice, type MarketPrice, type MarketSnapshot } from '@token-derby/shared';
import { LINE_PALETTE } from '../race/logic/chart';
import type { BoardHorse, ChartLine, MarketKey, MarketRow, MarketRunner, MarketSection } from './models';

/** A chip leads when its price is within this fraction of the row's top price. */
export const LEAD_FRACTION = 0.3;
/** Minimum RGB distance for two line colours to read as different. */
export const MIN_LINE_DISTANCE = 45;
/** Minimum RGB distance from the dark page background, below which a line vanishes. */
export const MIN_BG_DISTANCE = 40;
const BG_REFERENCE = '#050505';

type Priced = BoardHorse & { win: number; podium: number; divisionPrice: number | null; divisionPodiumPrice: number | null };

function joinPrices(horses: BoardHorse[], prices: MarketPrice[]): Priced[] {
  const byId = new Map(prices.map((p) => [p.horse_id, p]));
  return horses.map((h) => {
    const p = byId.get(h.horse_id);
    return { ...h, win: p?.win ?? 0, podium: p?.podium ?? 0, divisionPrice: p?.division ?? null, divisionPodiumPrice: p?.divisionPodium ?? null };
  });
}

function runners(members: Priced[], priceOf: (h: Priced) => number): MarketRunner[] {
  const sorted = members.map((h) => ({ horse: h as BoardHorse, price: priceOf(h) })).sort((a, b) => b.price - a.price);
  const threshold = (sorted[0] ? toPrice(sorted[0].price) : 0) * LEAD_FRACTION;
  return sorted.map((r) => ({ ...r, lead: toPrice(r.price) >= threshold }));
}

/** The race's Win/Podium rows, then Win/Podium per division (Win needs 2 joined, Podium 4). */
export function buildSections(horses: BoardHorse[], prices: MarketPrice[], divisionNames: readonly string[] | undefined, showNotJoined: boolean): MarketSection[] {
  const priced = joinPrices(horses, prices);
  const joined = priced.filter((h) => h.joined);
  const shown = showNotJoined ? priced : joined;
  const row = (id: string, name: string, market: MarketKey, division: number | null, count: number, members: Priced[], priceOf: (h: Priced) => number): MarketRow =>
    ({ id, name, runnerCount: count, market, division, runners: runners(members, priceOf) });

  const sections: MarketSection[] = [{
    heading: 'The race', runnerCount: null,
    rows: [
      row('win', 'To Win', 'win', null, joined.length, shown, (h) => h.win),
      row('podium', 'To Podium', 'podium', null, joined.length, shown, (h) => h.podium),
    ],
  }];

  const divisions = [...new Set(joined.map((h) => h.division).filter((d): d is number => d != null))].sort((a, b) => a - b);
  for (const d of divisions) {
    const members = shown.filter((h) => h.division === d);
    const joinedMembers = members.filter((h) => h.joined);
    const count = joinedMembers.length;
    const label = divisionNames?.[d - 1] ?? `Division ${d}`;
    const rows: MarketRow[] = [];
    if (count >= 2) rows.push(row(`division-${d}`, `Win ${label}`, 'division', d, count, members, (h) => h.divisionPrice ?? 0));
    // A snapshot predating the field has no division podium price: suppress rather than show 0.00.
    if (count >= 4 && joinedMembers.every((h) => h.divisionPodiumPrice != null)) {
      rows.push(row(`division-${d}-podium`, `Podium ${label}`, 'divisionPodium', d, count, members, (h) => h.divisionPodiumPrice ?? 0));
    }
    if (rows.length) sections.push({ heading: label, runnerCount: count, rows });
  }
  return sections;
}

export function findRow(sections: MarketSection[], id: string): MarketRow | null {
  for (const s of sections) {
    const r = s.rows.find((x) => x.id === id);
    if (r) return r;
  }
  return null;
}

/** The three joined horses with the best win price. */
export function topThree(horses: BoardHorse[], prices: MarketPrice[]): MarketRunner[] {
  const joined = joinPrices(horses.filter((h) => h.joined), prices);
  return runners(joined, (h) => h.win).slice(0, 3);
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function colourDistance(a: string, b: string): number {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  return Math.sqrt((ar - br) ** 2 + (ag - bg) ** 2 + (ab - bb) ** 2);
}

function unusable(candidate: string, used: readonly string[]): boolean {
  return colourDistance(candidate, BG_REFERENCE) < MIN_BG_DISTANCE || used.some((c) => colourDistance(c, candidate) < MIN_LINE_DISTANCE);
}

/** One line colour per horse: its silk, or the next non-clashing palette slot (one pass max). */
export function assignLineColours(horses: { horse_id: string; silk: string }[]): Map<string, string> {
  const out = new Map<string, string>();
  const used: string[] = [];
  let start = 0;
  for (const h of horses) {
    let colour = h.silk;
    if (unusable(colour, used)) {
      let idx = start;
      let tries = 0;
      while (tries < LINE_PALETTE.length && unusable(LINE_PALETTE[idx]!, used)) { idx = (idx + 1) % LINE_PALETTE.length; tries++; }
      colour = LINE_PALETTE[idx]!;
      start = (idx + 1) % LINE_PALETTE.length;
    }
    used.push(colour);
    out.set(h.horse_id, colour);
  }
  return out;
}

/** One line per runner from the recorded snapshots; a missing or null price is skipped, never interpolated. */
export function chartLines(history: MarketSnapshot[], runnersIn: MarketRunner[], market: MarketKey): ChartLine[] {
  const colours = assignLineColours(runnersIn.map((r) => ({ horse_id: r.horse.horse_id, silk: r.horse.colors.body })));
  return runnersIn.map((r) => {
    const points: ChartLine['points'] = [];
    for (const snap of history) {
      const value = snap.prices.find((p) => p.horse_id === r.horse.horse_id)?.[market];
      if (value != null) points.push({ bucket: snap.bucket, price: value });
    }
    return { horse: r.horse, colour: colours.get(r.horse.horse_id)!, points };
  });
}
