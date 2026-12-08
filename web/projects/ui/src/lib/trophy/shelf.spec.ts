import type { Trophy } from '@token-derby/shared';
import { shelfRows, slotsPerRow, sortShelf, trophyDate, trophyKey, trophyLines, trophyTitle, trophyWhere } from './shelf';

const t = (over: Partial<Trophy>): Trophy => ({
  kind: 'division', division: 2, division_name: 'Championship', org_id: 'o', org_name: 'Acme', season: 4, round: 7, race_id: 'r1',
  stable_horse_id: 'sh', horse_name: 'Grey Matter', at: '2026-11-03T21:15:00.000Z', ...over,
});

describe('trophy labels', () => {
  it('titles each kind', () => {
    expect(trophyTitle(t({ kind: 'season', division: 1 }))).toBe('Division 1 Champion');
    expect(trophyTitle(t({ kind: 'season', division: 4 }))).toBe('Division 4 Champion');
    expect(trophyTitle(t({ kind: 'race', division: null }))).toBe('Race Winner');
    expect(trophyTitle(t({ kind: 'division', division: 3 }))).toBe('Division 3 Race Win');
  });

  it('says where each kind was won', () => {
    expect(trophyWhere(t({ kind: 'season', round: undefined, race_id: undefined }))).toBe('Championship · Season 4');
    expect(trophyWhere(t({ kind: 'race', division: null }))).toBe('Season 4 · Round 7');
    expect(trophyWhere(t({}))).toBe('Championship · Season 4 · Round 7');
  });

  it('lists where, horse and a UTC d MMM yyyy date', () => {
    expect(trophyLines(t({}))).toEqual(['Championship · Season 4 · Round 7', 'Grey Matter', '3 Nov 2026']);
    expect(trophyDate(t({ at: '2026-09-30T23:30:00.000Z' }))).toBe('30 Sep 2026');
  });

  it('keys trophies like the server does', () => {
    expect(trophyKey(t({ kind: 'season', org_id: 'acme', season: 3, division: 1 }))).toBe('season#acme#3#1');
    expect(trophyKey(t({ kind: 'race', race_id: 'abc' }))).toBe('race#abc');
    expect(trophyKey(t({ race_id: 'abc' }))).toBe('division#abc');
  });
});

describe('sortShelf', () => {
  it('puts the best tier first, newest first within a tier', () => {
    const list = [
      t({ race_id: 'd3-new', division: 5, at: '2026-11-20T00:00:00Z' }),
      t({ race_id: 'd2-old', division: 2, at: '2026-10-01T00:00:00Z' }),
      t({ race_id: 'd1-old', division: 1, at: '2026-09-01T00:00:00Z' }),
      t({ race_id: 'd2-new', division: 2, at: '2026-11-01T00:00:00Z' }),
      t({ race_id: 'd3-old', division: 3, at: '2026-08-01T00:00:00Z' }),
    ];
    expect(sortShelf(list).map((x) => x.race_id)).toEqual(['d1-old', 'd2-new', 'd2-old', 'd3-new', 'd3-old']);
  });

  it('keeps race wins newest first', () => {
    const list = [t({ kind: 'race', division: null, race_id: 'a', at: '2026-10-01T00:00:00Z' }), t({ kind: 'race', division: null, race_id: 'b', at: '2026-11-01T00:00:00Z' })];
    expect(sortShelf(list).map((x) => x.race_id)).toEqual(['b', 'a']);
  });
});

describe('shelf rows', () => {
  it('fits whole slots across the plank, never fewer than one', () => {
    // 20px of plank padding; the last slot needs no trailing gap.
    expect(slotsPerRow(20 + 4 * 70 - 14, 70)).toBe(4);
    expect(slotsPerRow(20 + 4 * 70 - 15, 70)).toBe(3);
    expect(slotsPerRow(0, 70)).toBe(1);
  });

  it('shows two rows then counts the rest as +N more', () => {
    const r = shelfRows([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 3, false);
    expect(r.rows).toEqual([[1, 2, 3], [4, 5, 6]]);
    expect(r.hidden).toBe(4);
    expect(r.toggle).toBe('more');
  });

  it('shows every row when open, with Show less', () => {
    const r = shelfRows([1, 2, 3, 4, 5, 6, 7], 3, true);
    expect(r.rows).toEqual([[1, 2, 3], [4, 5, 6], [7]]);
    expect(r.hidden).toBe(0);
    expect(r.toggle).toBe('less');
  });

  it('needs no toggle when everything fits in two rows', () => {
    expect(shelfRows([1, 2, 3, 4, 5, 6], 3, false).toggle).toBeNull();
    expect(shelfRows([1, 2, 3, 4, 5, 6], 3, true).toggle).toBeNull();
    expect(shelfRows([], 3, false)).toEqual({ rows: [], hidden: 0, toggle: null });
  });
});
