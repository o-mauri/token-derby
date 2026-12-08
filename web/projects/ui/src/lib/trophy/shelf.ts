import { trophyTier, type Trophy, type TrophyKind } from '@token-derby/shared';

// Fixed names: Node's en-GB ICU says "Sept", the browsers say "Sep".
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Rows shown on each shelf before "+N more". */
export const SHELF_SHOWN_ROWS = 2;
/** Space between trophies on a plank, and the plank's side padding, in px. */
export const SHELF_GAP = 14;
export const SHELF_PAD = 10;

export const TROPHY_SHELVES: readonly { readonly kind: TrophyKind; readonly label: string }[] = [
  { kind: 'season', label: 'Season titles' },
  { kind: 'race', label: 'Race wins' },
  { kind: 'division', label: 'Division wins' },
];

/** A stable id, matching the trophy's key on the server. */
export function trophyKey(t: Trophy): string {
  return t.kind === 'season' ? `season#${t.org_id}#${t.season}#${t.division}` : `${t.kind}#${t.race_id ?? `${t.org_id}#${t.season}#${t.round}`}`;
}

/** "Division 2 Champion", "Race Winner" or "Division 3 Race Win". */
export function trophyTitle(t: Trophy): string {
  if (t.kind === 'race') return 'Race Winner';
  return t.kind === 'season' ? `Division ${t.division} Champion` : `Division ${t.division} Race Win`;
}

/** Where it was won: division and season for a title, season and round for a race, all three for a division win. */
export function trophyWhere(t: Trophy): string {
  const round = t.round == null ? [] : [`Round ${t.round}`];
  const parts = t.kind === 'race' ? [`Season ${t.season}`, ...round] : [t.division_name, `Season ${t.season}`, ...(t.kind === 'division' ? round : [])];
  return parts.join(' · ');
}

/** "14 Nov 2026", in UTC. */
export function trophyDate(t: Trophy): string {
  const d = new Date(t.at);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** The tooltip's lines under the title: where, horse, date. */
export function trophyLines(t: Trophy): string[] {
  return [trophyWhere(t), t.horse_name, trophyDate(t)];
}

/** Best tier first, newest first within a tier; ties keep their input order. */
export function sortShelf(trophies: readonly Trophy[]): Trophy[] {
  return [...trophies].sort((a, b) => trophyTier(a.division) - trophyTier(b.division) || Date.parse(b.at) - Date.parse(a.at));
}

/** How many slots fit across a shelf of this width; always at least one. */
export function slotsPerRow(width: number, slot: number): number {
  return Math.max(1, Math.floor((width - 2 * SHELF_PAD + SHELF_GAP) / slot));
}

export type ShelfRows<T> = { readonly rows: T[][]; readonly hidden: number; readonly toggle: 'more' | 'less' | null };

/** Chunks a shelf into rows; closed, only the first SHELF_SHOWN_ROWS show and the rest count as hidden. */
export function shelfRows<T>(items: readonly T[], perRow: number, open: boolean): ShelfRows<T> {
  const all: T[][] = [];
  for (let i = 0; i < items.length; i += perRow) all.push(items.slice(i, i + perRow));
  const rows = open ? all : all.slice(0, SHELF_SHOWN_ROWS);
  const hidden = items.length - rows.reduce((n, r) => n + r.length, 0);
  return { rows, hidden, toggle: hidden > 0 ? 'more' : open && all.length > SHELF_SHOWN_ROWS ? 'less' : null };
}
