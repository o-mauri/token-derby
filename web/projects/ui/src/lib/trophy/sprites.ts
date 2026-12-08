import type { TrophyKind } from '@token-derby/shared';

// Pixel-art trophies, ported from the approved trophy room art reference.
// Each sprite is drawn once into a colour grid, then painted at any integer scale.

export type TrophySprite = 'season1' | 'season2' | 'season3' | 'race' | 'div1' | 'div2' | 'div3';
export type TrophyTier = 1 | 2 | 3;
export type SpritePixels = { readonly w: number; readonly h: number; readonly px: readonly (string | null)[] };

type Shade = 'G' | 'H' | 'D';
type Palette = Readonly<Record<Shade, string>>;

// Palettes, verbatim from the art reference.
const FIN = {
  gold: { G: '#ffd34d', H: '#fff6c2', D: '#b8860b' },
  silver: { G: '#cfd8dc', H: '#ffffff', D: '#8a9ba4' },
  bronze: { G: '#cd7f32', H: '#f0b27a', D: '#8b5a2b' },
} as const satisfies Record<string, Palette>;
const BASES = {
  walnut: { G: '#6b3f1f', H: '#8b5a2b', D: '#3e2410' },
  marble: { G: '#3a3a44', H: '#62626e', D: '#26262d' },
  stone: { G: '#e0ddd5', H: '#ffffff', D: '#a9a59a' },
} as const satisfies Record<string, Palette>;

type Design = {
  fin: keyof typeof FIN; base: keyof typeof BASES; baseStyle: 1 | 2; stem: 'none' | 2 | 3;
  body: 'none' | 'vase' | 'globe'; handle: 'none' | 'ear' | 'loop'; topper: 'statue' | 'star' | 'lid'; size: number; gem?: string;
};

// The three season designs (every one has a plaque band), as in the art reference's TYPES.
const SEASONS: Record<'season1' | 'season2' | 'season3', Design> = {
  season1: { fin: 'gold', base: 'marble', baseStyle: 1, stem: 'none', body: 'none', handle: 'none', topper: 'statue', size: 1.5 },
  season2: { fin: 'silver', base: 'marble', baseStyle: 1, stem: 3, body: 'vase', handle: 'ear', topper: 'star', size: 1.4, gem: '#1e88e5' },
  season3: { fin: 'bronze', base: 'marble', baseStyle: 2, stem: 2, body: 'globe', handle: 'loop', topper: 'lid', size: 1.3 },
};

const STATUE = ['..................HG........', '..................GG........', '.................DDGD.......', '.................DDGGGD.....', '................DDGGGEGD....', '................DDGGGGGGGD..', '...............DDDGGGGGGGD..', '...............DDGGD...GGD..', '..............DDDGD.........', '..............DDGGGD........', '.............HGGGGGGGGD.....', '............HGGGGGGGGGD.....', '...........HGGGGGGGGD.GG....', '..........HGGGGGGGD...GG....', '.........HGGGGGGGGD...GDD...', '.........GGGGGGGGGGGD..D....', '.....DDDDGGGGGGD..GGD.......', '...DDDDDDGGGGGD...GG........', '..DDDDDGGGGGGD....DG........', '..DDD.GGGGGGGGD..DD.........', '..DD...GGGGGGD..............', '.DDD...GGGGGGGD.............', '.DD.....GGGGGGD.............', '.DD......GGGGGGD............', '..D.......GGGGGD............', '..DD......GGD.GG............', '..DD.....HGD..GG............', '.........GG...GG............', '........DD...DDD............', '.........D....D.............'];
const TOPPERS: Record<Exclude<Design['topper'], 'statue'>, readonly string[]> = {
  lid: ['..G..', '.GGG.', 'GHGGD'],
  star: ['..G..', '..G..', 'GGHGG', '.GGG.', '.G.G.'],
};

/** A colour grid standing in for a canvas: rects clip to the edges like fillRect. */
class Grid {
  readonly px: (string | null)[];
  constructor(readonly w: number, readonly h: number) { this.px = new Array<string | null>(w * h).fill(null); }
  rect(x: number, y: number, w: number, h: number, col: string): void {
    for (let yy = Math.max(0, y); yy < Math.min(this.h, y + h); yy++) for (let xx = Math.max(0, x); xx < Math.min(this.w, x + w); xx++) this.px[yy * this.w + xx] = col;
  }
  dot(x: number, y: number, col: string): void { this.rect(x, y, 1, 1, col); }
}

type Row = { hw: number; pal: Palette; gem?: boolean };

// Stacks rows bottom-up from base to rim, then adds handles and the topper; port of the art's build().
function build(t: Design): SpritePixels {
  const W = 30, rows: Row[] = [], metal: Palette = FIN[t.fin], big = t.size, b: Palette = BASES[t.base];
  const push = (h: number, wf: (x: number) => number, pal: Palette, extra: Partial<Row> = {}) => { for (let i = 0; i < h; i++) rows.push({ hw: Math.max(1, Math.round(wf(h === 1 ? 1 : i / (h - 1)))), pal, ...extra }); };
  const S = (n: number) => n * big, H = (n: number) => Math.max(3, Math.round(n * big));
  const bw = Math.round(S(6.5)), tall = big > 1.2;
  if (t.baseStyle === 1) { push(2, () => bw, b); push(tall ? 3 : 2, () => bw - 2, b); }
  else push(tall ? 5 : 3, (x) => bw - x * 2, b);
  push(1, () => bw - 2, metal);
  if (t.stem === 2) push(H(4), (x) => 3 - x * 2, metal);
  else if (t.stem === 3) { push(2, () => 1, metal); push(1, () => 2, metal, { gem: true }); push(1, () => 1, metal); }
  const bodyStart = rows.length;
  if (t.body === 'globe') push(H(10), (x) => S(1 + 4.5 * Math.sin(Math.PI * (0.08 + x * 0.84))), metal);
  if (t.body === 'vase') { push(H(12), (x) => S(2 + 3.2 * Math.sin(Math.PI * x * 0.9) - (x > 0.8 ? 1 : 0)), metal); push(1, () => S(3.5), metal); }
  const bodyEnd = rows.length;
  if (t.gem) rows[bodyStart + Math.floor((bodyEnd - bodyStart) * 0.45)]!.gem = true;

  const Hh = rows.length + 30, g = new Grid(W, Hh), cx = W / 2;
  let topY = 0;
  rows.forEach((row, i) => {
    const y = Hh - 1 - i, x0 = cx - row.hw + 1, x1 = cx + row.hw;
    for (let x = x0; x < x1; x++) { const rel = (x - x0) / Math.max(1, x1 - x0 - 1); g.dot(x, y, row.pal[rel > 0.78 ? 'D' : (rel > 0.12 && rel < 0.32) ? 'H' : 'G']); }
    if (row.gem) g.rect(cx, y - 1, 1, 2, t.gem ?? '#e53935');
    topY = y;
  });
  if (t.handle !== 'none') {
    const mid = bodyStart + Math.floor((bodyEnd - bodyStart) * 0.55);
    const y = Hh - 1 - mid;
    for (const side of [-1, 1]) {
      const edge = (yy: number) => { const rw = rows[Hh - 1 - yy]!; return side < 0 ? cx - rw.hw + 1 : cx + rw.hw - 1; };
      if (t.handle === 'loop') {
        const xo = edge(y) + side * 3;
        for (const yy of [y - 3, y + 2]) { const e = edge(yy); g.rect(Math.min(e, xo), yy, Math.abs(xo - e) + 1, 1, metal.G); }
        g.rect(xo, y - 3, 1, 6, metal.G);
      } else {
        const e0 = edge(y), dot = (dx: number, yy: number, col: string) => g.dot(e0 + side * dx, yy, col);
        const join = (yy: number, dx: number) => { const e = edge(yy), xo = e0 + side * dx; g.rect(Math.min(e, xo), yy, Math.abs(xo - e) + 1, 1, metal.G); };
        join(y - 6, 2); dot(3, y - 5, metal.G); for (let yy = y - 4; yy <= y - 1; yy++) dot(4, yy, metal.G); dot(3, y, metal.G); dot(2, y + 1, metal.G); join(y + 2, 1);
        dot(4, y - 4, metal.H);
      }
    }
  }
  const cxi = Math.round(cx);
  const put = (pat: readonly string[], pal: Readonly<Record<string, string>>) => pat.forEach((line, j) => [...line].forEach((ch, i) => {
    const col = pal[ch];
    if (col) g.dot(cxi - Math.floor(line.length / 2) + i, topY - pat.length + j, col);
  }));
  if (t.topper === 'statue') put(STATUE, { ...metal, E: '#5a3c00' });
  else put(TOPPERS[t.topper], metal);
  return crop(g);
}

// Drops the empty rows above the topper.
function crop(g: Grid): SpritePixels {
  let first = 0;
  while (first < g.h && g.px.slice(first * g.w, (first + 1) * g.w).every((c) => c === null)) first++;
  return { w: g.w, h: g.h - first, px: g.px.slice(first * g.w) };
}

/** A symmetric mask about the centre column, for the hand-drawn race trophies. */
function shape(w: number, h: number) {
  const on = new Set<string>(), cx = (w - 1) / 2;
  const s = {
    w, h, cx,
    has: (x: number, y: number) => on.has(x + ',' + y),
    dot: (dx: number, y: number) => { on.add((cx + dx) + ',' + y); on.add((cx - dx) + ',' + y); return s; },
    row: (y: number, hw: number) => { for (let dx = 0; dx <= hw; dx++) s.dot(dx, y); return s; },
    fill: (fn: (dx: number, y: number) => boolean) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (fn(x - cx, y)) on.add(x + ',' + y); return s; },
  };
  return s;
}
type Shape = ReturnType<typeof shape>;

// Metal lit from the left: shaded on the right and bottom edges, highlit on the left and top.
function paintMetal(g: Grid, s: Shape, p: Palette): void {
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    if (!s.has(x, y)) continue;
    const k: Shade = !s.has(x + 1, y) || !s.has(x, y + 1) ? 'D' : !s.has(x - 1, y) || !s.has(x, y - 1) ? 'H' : 'G';
    g.dot(x, y, p[k]);
  }
}

function paintBase(g: Grid, cx: number, y0: number, hws: readonly number[], p: Palette): void {
  hws.forEach((hw, i) => { for (let dx = -hw; dx <= hw; dx++) g.dot(cx + dx, y0 + i, p[i === 0 ? 'H' : dx === hw ? 'D' : dx === -hw ? 'H' : 'G']); });
}

const DRAW: Record<'race' | 'div1' | 'div2' | 'div3', () => Grid> = {
  // Overall race win: gold horseshoe, open end up, stone plinth.
  race() {
    const g = new Grid(21, 27), cy = 9;
    const s = shape(21, 27).fill((dx, y) => {
      const d = Math.hypot(dx, y - cy), a = Math.abs(dx);
      return y >= cy ? d <= 9.4 && d >= 4.6 : y >= 1 && a >= 5 && a <= 9;
    });
    s.dot(5, 0).dot(6, 0).dot(8, 0).dot(9, 0);
    for (let y = 18; y <= 20; y++) s.dot(0, y);
    s.row(21, 1);
    paintMetal(g, s, FIN.gold);
    for (const [dx, y] of [[7, 3], [7, 7], [7, 12], [4, 16]] as const) { g.dot(s.cx + dx, y, '#8a6200'); g.dot(s.cx - dx, y, '#8a6200'); }
    paintBase(g, s.cx, 22, [4, 5, 5, 6, 6], BASES.stone);
    return g;
  },
  // Division 1 race win: gold loving cup with long side handles.
  div1() {
    const g = new Grid(23, 23), s = shape(23, 23);
    s.row(0, 0).row(1, 1);
    [7, 6, 6, 6, 5, 5, 5, 4, 4, 3, 2, 2].forEach((hw, i) => s.row(2 + i, hw));
    for (let dx = 7; dx <= 9; dx++) s.dot(dx, 3);
    for (let y = 4; y <= 7; y++) s.dot(9, y);
    s.dot(8, 8).dot(7, 9).dot(6, 10).dot(5, 10);
    s.row(14, 0).row(15, 1).row(16, 0).row(17, 2).row(18, 3);
    paintMetal(g, s, FIN.gold);
    paintBase(g, s.cx, 19, [5, 5, 6, 6], BASES.walnut);
    return g;
  },
  // Division 2 race win: silver salver standing on a small easel.
  div2() {
    const g = new Grid(21, 25), cy = 9;
    const s = shape(21, 25).fill((dx, y) => Math.hypot(dx, y - cy) <= 9.4);
    s.row(19, 1).row(20, 2);
    paintMetal(g, s, FIN.silver);
    for (let y = 0; y < 19; y++) for (let x = 0; x < 21; x++) {
      const d = Math.hypot(x - s.cx, y - cy);
      if (d < 1.5) g.dot(x, y, FIN.silver.H);
      else if (d >= 4.5 && d < 5.5) g.dot(x, y, FIN.silver.D);
      else if (d < 7) g.dot(x, y, '#b4c0c6');
    }
    for (const [x, y] of [[4, 4], [5, 3], [6, 2]] as const) g.dot(x, y, '#ffffff');
    paintBase(g, s.cx, 21, [5, 5, 6, 6], BASES.walnut);
    return g;
  },
  // Lower-division race win: plain bronze cup with small ear handles.
  div3() {
    const g = new Grid(19, 18), s = shape(19, 18);
    [5, 5, 5, 5, 4, 4, 3, 2, 1].forEach((hw, i) => s.row(i, hw));
    s.dot(6, 1).dot(7, 1).dot(7, 2).dot(7, 3).dot(6, 4).dot(6, 5);
    s.row(9, 0).row(10, 0).row(11, 0).row(12, 1).row(13, 2);
    paintMetal(g, s, FIN.bronze);
    paintBase(g, s.cx, 14, [4, 4, 5, 5], BASES.walnut);
    return g;
  },
};

/** Which of the seven designs a trophy wears. Race wins have one design whatever the tier. */
export function trophySprite(kind: TrophyKind, tier: TrophyTier): TrophySprite {
  if (kind === 'race') return 'race';
  return kind === 'season' ? `season${tier}` : `div${tier}`;
}

const cache = new Map<TrophySprite, SpritePixels>();

/** A trophy's pixels, drawn once and cached. */
export function spritePixels(sprite: TrophySprite): SpritePixels {
  let px = cache.get(sprite);
  if (!px) {
    px = sprite === 'season1' || sprite === 'season2' || sprite === 'season3' ? build(SEASONS[sprite]) : DRAW[sprite]();
    cache.set(sprite, px);
  }
  return px;
}

/** Sizes the canvas to the sprite's own pixels and paints it; CSS does the scaling. */
export function paintTrophy(canvas: HTMLCanvasElement, kind: TrophyKind, tier: TrophyTier): void {
  const { w, h, px } = spritePixels(trophySprite(kind, tier));
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  if (!g) return;
  const img = g.createImageData(w, h);
  px.forEach((col, i) => {
    if (!col) return;
    const n = parseInt(col.slice(1), 16);
    img.data.set([n >> 16, (n >> 8) & 255, n & 255, 255], i * 4);
  });
  g.putImageData(img, 0, 0);
}
