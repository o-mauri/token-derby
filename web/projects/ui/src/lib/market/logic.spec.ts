import type { MarketPrice, MarketSnapshot } from '@token-derby/shared';
import { assignLineColours, buildSections, chartLines, findRow, rankedJoined } from './logic';
import type { BoardHorse, MarketRunner } from './models';

const colors = { body: '#c00', mane: '#000', tail: '#000', saddle: '#333' };
const horse = (id: string, division?: number, joined = true, body = '#c00'): BoardHorse =>
  ({ horse_id: id, name: id, colors: { ...colors, body }, division, joined });
const price = (id: string, o: Partial<MarketPrice> = {}): MarketPrice =>
  ({ horse_id: id, joined: true, win: 0.1, podium: 0.3, division: null, divisionPodium: null, ...o });

function division(d: number, ids: string[], p: Partial<MarketPrice> = { division: 0.25, divisionPodium: 0.9 }) {
  return { horses: ids.map((i) => horse(i, d)), prices: ids.map((i) => price(i, p)) };
}
function rowNames(horses: BoardHorse[], prices: MarketPrice[], names: string[]): string[] {
  return buildSections(horses, prices, names, false).flatMap((s) => s.rows.map((r) => r.name));
}

describe('buildSections', () => {
  it('produces the eight fixed-order rows for a three-division race', () => {
    const ds = [division(1, ['a1', 'a2', 'a3', 'a4']), division(2, ['b1', 'b2', 'b3', 'b4']), division(3, ['c1', 'c2', 'c3', 'c4'])];
    expect(rowNames(ds.flatMap((d) => d.horses), ds.flatMap((d) => d.prices), ['Alpha', 'Beta', 'Gamma'])).toEqual([
      'To Win', 'To Podium', 'Win Alpha', 'Podium Alpha', 'Win Beta', 'Podium Beta', 'Win Gamma', 'Podium Gamma',
    ]);
  });

  it('gives rows ids, markets, divisions and runner counts', () => {
    const d = division(2, ['a', 'b', 'c', 'd']);
    const s = buildSections(d.horses, d.prices, undefined, false);
    expect(s.map((x) => x.heading)).toEqual(['The race', 'Division 2']);
    expect(s[1]!.runnerCount).toBe(4);
    expect(s.flatMap((x) => x.rows.map((r) => [r.id, r.market, r.division]))).toEqual([
      ['win', 'win', null], ['podium', 'podium', null], ['division-2', 'division', 2], ['division-2-podium', 'divisionPodium', 2],
    ]);
  });

  it('suppresses every division row for a division of 1 runner', () => {
    const d = division(1, ['a'], { division: 1, divisionPodium: 1 });
    expect(buildSections(d.horses, d.prices, ['Solo'], false).map((s) => s.heading)).toEqual(['The race']);
  });

  it('keeps the win row but drops the podium row for a division of 3', () => {
    const d = division(1, ['a', 'b', 'c'], { division: 0.33, divisionPodium: 1 });
    expect(rowNames(d.horses, d.prices, ['Trio'])).toEqual(['To Win', 'To Podium', 'Win Trio']);
  });

  it('suppresses the podium row when divisionPodium is missing', () => {
    const d = division(1, ['a', 'b', 'c', 'd'], { division: 0.25, divisionPodium: null });
    expect(rowNames(d.horses, d.prices, ['Quartet'])).toEqual(['To Win', 'To Podium', 'Win Quartet']);
  });

  it('does not reorder rows when a division is priced near-certain', () => {
    const open = division(1, ['a1', 'a2', 'a3', 'a4'], { division: 0.25, divisionPodium: 0.5 });
    const locked = division(2, ['b1', 'b2', 'b3', 'b4'], { division: 0.98, divisionPodium: 0.99 });
    expect(rowNames([...open.horses, ...locked.horses], [...open.prices, ...locked.prices], ['Open', 'Locked'])).toEqual([
      'To Win', 'To Podium', 'Win Open', 'Podium Open', 'Win Locked', 'Podium Locked',
    ]);
  });

  it('marks as lead every runner within 0.3 of the top price', () => {
    const hs = ['a', 'b', 'c'].map((i) => horse(i));
    const ps = [price('a', { win: 0.8 }), price('b', { win: 0.3 }), price('c', { win: 0.05 })];
    const win = findRow(buildSections(hs, ps, undefined, false), 'win')!;
    expect(win.runners.map((r) => [r.horse.horse_id, r.lead])).toEqual([['a', true], ['b', true], ['c', false]]);
  });

  describe('not-joined runners', () => {
    const hs = [horse('a'), horse('b'), horse('nj', undefined, false)];
    const ps = [price('a', { win: 0.5 }), price('b', { win: 0.3 }), price('nj', { win: 0.9 })];
    const ids = (show: boolean) => findRow(buildSections(hs, ps, undefined, show), 'win')!.runners.map((r) => r.horse.horse_id);

    it('hides not-joined unless asked', () => {
      expect(ids(false)).toEqual(['a', 'b']);
      expect(ids(true)).toEqual(['nj', 'a', 'b']);
    });

    it('counts only joined runners either way', () => {
      expect(findRow(buildSections(hs, ps, undefined, true), 'win')!.runnerCount).toBe(2);
    });
  });
});

describe('findRow', () => {
  it('finds a division podium row and returns null for an unknown id', () => {
    const d = division(2, ['a', 'b', 'c', 'd']);
    const s = buildSections(d.horses, d.prices, undefined, false);
    expect(findRow(s, 'division-2-podium')?.name).toBe('Podium Division 2');
    expect(findRow(s, 'nope')).toBeNull();
  });
});

describe('rankedJoined', () => {
  it('lists every joined horse, best win price first', () => {
    const hs = [horse('a'), horse('b'), horse('c'), horse('d'), horse('e')];
    const ps = [price('a', { win: 0.2 }), price('b', { win: 0.4 }), price('c', { win: 0.3 }), price('d', { win: 0.05 }), price('e', { win: 0.1 })];
    expect(rankedJoined(hs, ps).map((r) => r.horse.horse_id)).toEqual(['b', 'c', 'a', 'e', 'd']);
  });

  it('ignores not-joined even when one is the favourite', () => {
    const hs = [horse('a'), horse('b'), horse('c'), horse('d'), horse('nj', undefined, false)];
    const ps = [price('a', { win: 0.2 }), price('b', { win: 0.4 }), price('c', { win: 0.3 }), price('d', { win: 0.1 }), price('nj', { win: 0.9 })];
    expect(rankedJoined(hs, ps).map((r) => r.horse.horse_id)).toEqual(['b', 'c', 'a', 'd']);
  });
});

const snap = (bucket: number, prices: MarketPrice[]): MarketSnapshot => ({ race_id: 'r', bucket, computed_at: '', not_joined: [], prices });
const runner = (id: string, body = '#c00'): MarketRunner => ({ horse: horse(id, undefined, true, body), price: 0.5, lead: true });

describe('chartLines', () => {
  it('starts a late joiner at its first bucket', () => {
    const history = [snap(100, []), snap(150, [price('h1', { win: 0.5 })]), snap(200, [price('h1', { win: 0.6 })])];
    expect(chartLines(history, [runner('h1')], 'win')[0]!.points).toEqual([{ bucket: 150, price: 0.5 }, { bucket: 200, price: 0.6 }]);
  });

  it('skips a null division value rather than treating it as zero', () => {
    expect(chartLines([snap(100, [price('h1')])], [runner('h1')], 'division')[0]!.points).toEqual([]);
  });

  it('returns an empty line for an empty history', () => {
    expect(chartLines([], [runner('h1')], 'win')[0]!.points).toEqual([]);
  });

  it('gives a distinct colour to near-identical silks', () => {
    const lines = chartLines([], [runner('a', '#7E93A3'), runner('b', '#7B909F')], 'win');
    expect(lines[0]!.colour).toBe('#7E93A3');
    expect(lines[1]!.colour).not.toBe(lines[0]!.colour);
  });
});

describe('assignLineColours', () => {
  it('keeps each silk when they are all distinct', () => {
    const c = assignLineColours([{ horse_id: 'a', silk: '#C8102E' }, { horse_id: 'b', silk: '#0F6E6E' }]);
    expect([c.get('a'), c.get('b')]).toEqual(['#C8102E', '#0F6E6E']);
  });

  it('terminates and colours every horse when the palette is exhausted', () => {
    const c = assignLineColours(Array.from({ length: 24 }, (_, i) => ({ horse_id: `h${i}`, silk: '#8B4513' })));
    expect(c.size).toBe(24);
  });

  it('does not hand out a palette colour that clashes with one already assigned', () => {
    const c = assignLineColours([{ horse_id: 'a', silk: '#C8102E' }, { horse_id: 'b', silk: '#C8102E' }]);
    expect(c.get('b')).not.toBe('#e6194b');
    expect(c.get('b')).not.toBe(c.get('a'));
  });

  it('replaces a black silk that would vanish on a dark theme', () => {
    expect(assignLineColours([{ horse_id: 'a', silk: '#000000' }]).get('a')).not.toBe('#000000');
  });
});
