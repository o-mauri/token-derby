import type { AchievementRing, Tier } from '@token-derby/shared';
import { SCENES, SCENE_SIZE, drawScene } from './scenes';

// A 90x90 grid: black-edged ring around the 76x76 scene, which sits 7px in.
export const BADGE_GRID = 90;
const GR = 44.5;
const OFS = 7;

type Rgb = readonly [number, number, number];
type RingKey = Exclude<Tier, 'legendary'> | Exclude<AchievementRing, 'tier'>;

// [light, mid, dark]: lit top-left, shaded bottom-right.
const RINGS: Record<RingKey, readonly [string, string, string]> = {
  bronze: ['#f6c08a', '#cd7f32', '#8a4b14'], silver: ['#ffffff', '#c0c6cf', '#6b7482'], gold: ['#fff1a8', '#ffd166', '#b07a12'],
  platinum: ['#ffffff', '#dcdcec', '#8a88a6'],
  repeat: ['#c4ffd6', '#7bed9f', '#2e9e5b'], secret: ['#ffd1ea', '#f472b6', '#9d2463'], league: ['#e9d5ff', '#c084fc', '#6b21a8'],
};

const BLACK: Rgb = [0, 0, 0];
const WHITE: Rgb = [255, 255, 255];

function hex(col: string): Rgb {
  let h = col.replace('#', '');
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as unknown as Rgb;
}

function hsl(h: number, s: number, l: number): Rgb {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return [f(0), f(8), f(4)];
}

/** Which ring colours a badge wears: its tier for tiered badges, else its kind. */
export function ringKey(ring: AchievementRing, tier: Tier | undefined): RingKey | 'legendary' {
  return ring === 'tier' ? (tier ?? 'bronze') : ring;
}

/** Paints one frame of a badge. Locked badges come out greyscale and dimmed. */
export function paintBadge(canvas: HTMLCanvasElement, scene: string, ring: AchievementRing, tier: Tier | undefined, locked: boolean, frame: number): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  const N = BADGE_GRID, t = frame, key = ringKey(ring, tier);
  const px = drawScene(SCENES[scene] ?? SCENES['question']!, t);
  const img = g.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = x + 0.5 - N / 2, dy = y + 0.5 - N / 2, d = Math.hypot(dx, dy);
    if (d > GR) continue;
    const lit = (-dx - dy) / (Math.SQRT2 * d || 1);
    let col: Rgb;
    if (d > GR - 2) col = BLACK;
    else if (d > GR - 7) {
      if (key === 'legendary') {
        // Hue runs round the ring and turns with time; a white glint chases it.
        const h = (Math.atan2(dy, dx) * 180 / Math.PI + t * 24 + 720) % 360;
        col = hsl(h, 0.95, (lit > 0.45 ? 80 : lit < -0.45 ? 48 : 64) / 100);
        const sa = (t * 0.35) % (2 * Math.PI), pa = Math.atan2(dy, dx) + Math.PI;
        if (Math.abs(pa - sa) < 0.12) col = WHITE;
      } else {
        const [hi, mid, lo] = RINGS[key];
        col = hex(lit > 0.45 ? hi : lit < -0.45 ? lo : mid);
      }
    } else if (d > GR - 8) col = BLACK;
    else {
      const c = px[(y - OFS) * SCENE_SIZE + (x - OFS)];
      col = c ? hex(c) : BLACK;
    }
    if (locked) {
      const grey = Math.round((0.299 * col[0] + 0.587 * col[1] + 0.114 * col[2]) * 0.55);
      col = [grey, grey, grey];
    }
    const i = (y * N + x) * 4;
    img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}
