import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { HATS, type Hat, type HatCatalogResponse } from '@token-derby/shared';
import { getHats } from '../api/endpoints.js';
import { homeDir } from '../paths.js';

export type HatCatalog = { byId(id: string): Hat | undefined; all(): Hat[] };

type LoadOpts = {
  fetchHats?: (signal: AbortSignal) => Promise<HatCatalogResponse>;
  timeoutMs?: number;
};

const ROW = /^[.AQCDF]{11}$/;
const RARITIES = new Set(['common', 'rare', 'epic', 'legendary', 'limited']);
const HEX = /^#[0-9a-fA-F]{6}$/;
const hexMap = (m: unknown) =>
  !!m && typeof m === 'object' && typeof (m as any).A === 'string' &&
  Object.values(m as object).every(v => typeof v === 'string' && HEX.test(v));

export function isValidHat(x: unknown): x is Hat {
  const h = x as any;
  if (!h || typeof h.id !== 'string' || typeof h.name !== 'string') return false;
  if (!RARITIES.has(h.rarity)) return false;
  // Renderers size a canvas from anchor_x, so keep it a small integer near the 32-wide sprite.
  if (h.width !== 11 || !Number.isInteger(h.anchor_x) || h.anchor_x < -11 || h.anchor_x > 43) return false;
  if (!Array.isArray(h.rows) || h.rows.length === 0 || !h.rows.every((r: unknown) => typeof r === 'string' && ROW.test(r))) return false;
  // Matches isAnimatedHat, which treats any `animation` key as animated.
  if ('animation' in h) {
    const a = h.animation;
    return !!a && hexMap(h.colors) && Array.isArray(a.frames) && a.frames.length > 0 &&
      a.frames.every((f: unknown) => typeof f === 'string' && HEX.test(f)) && typeof a.fps === 'number' && a.fps > 0;
  }
  return Array.isArray(h.variants) && h.variants.length > 0 && h.variants.every(hexMap);
}

function catalogOf(hats: Hat[]): HatCatalog {
  const map = new Map(hats.map(h => [h.id, h]));
  return { byId: id => map.get(id), all: () => [...map.values()] };
}

export function bundledCatalog(): HatCatalog {
  return catalogOf(HATS);
}

// Remote wins by id; bundled hats the remote lacks are kept.
function merged(remote: Hat[]): HatCatalog {
  const byId = new Map(HATS.map(h => [h.id, h]));
  for (const h of remote) byId.set(h.id, h);
  return catalogOf([...byId.values()]);
}

const cacheFile = () => path.join(homeDir(), 'hats.json');

function validHats(body: unknown): Hat[] | null {
  const hats = (body as any)?.hats;
  return Array.isArray(hats) ? hats.filter(isValidHat) : null;
}

async function fetchWithTimeout(fetchHats: LoadOpts['fetchHats'] & {}, timeoutMs: number): Promise<unknown> {
  const ctrl = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { ctrl.abort(); reject(new Error('timeout')); }, timeoutMs);
  });
  try {
    return await Promise.race([fetchHats(ctrl.signal), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** The live hat catalogue: API first, then the last cached copy, then the bundled one. */
export async function loadHatCatalog(opts: LoadOpts = {}): Promise<HatCatalog> {
  const { fetchHats = getHats, timeoutMs = 2000 } = opts;
  try {
    const hats = validHats(await fetchWithTimeout(fetchHats, timeoutMs));
    if (hats) {
      try {
        await fs.mkdir(homeDir(), { recursive: true });
        await fs.writeFile(cacheFile(), JSON.stringify({ hats }));
      } catch { /* an unwritable home still gets the fresh catalogue */ }
      return merged(hats);
    }
  } catch { /* offline, slow or a bad response: fall through */ }
  try {
    const hats = validHats(JSON.parse(await fs.readFile(cacheFile(), 'utf8')));
    if (hats) return merged(hats);
  } catch { /* no cache, or a corrupt one */ }
  return bundledCatalog();
}
