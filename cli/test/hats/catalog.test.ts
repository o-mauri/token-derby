import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { HATS, type Hat, type HatCatalogResponse } from '@token-derby/shared';
import { loadHatCatalog, isValidHat } from '../../src/hats/catalog.js';

const SNOW_GLOBE: Hat = {
  id: 'snow_globe', name: 'Snow Globe', rarity: 'limited', width: 11, anchor_x: 23,
  rows: ['...........', '...........', '...........', '...........', '...........', '...........', '....AAA....', '...AQQQA...', '...AAAAA...', '...CCCCC...'],
  variants: [{ A: '#cfe8ff', Q: '#ffffff', C: '#6b4226' }],
  rollable: false,
} as Hat;

let home: string;
const cacheFile = () => path.join(home, 'hats.json');
const remote = (hats: unknown[]) => async (): Promise<HatCatalogResponse> => ({ hats: hats as Hat[] });
const offline = async (): Promise<HatCatalogResponse> => { throw new Error('offline'); };

beforeEach(async () => {
  home = await fs.mkdtemp(path.join(os.tmpdir(), 'td-hats-'));
  process.env.TOKEN_DERBY_HOME = home;
});
afterEach(async () => {
  delete process.env.TOKEN_DERBY_HOME;
  vi.useRealTimers();
  await fs.rm(home, { recursive: true, force: true });
});

describe('loadHatCatalog', () => {
  it('uses a remote-only hat and writes the cache', async () => {
    const cat = await loadHatCatalog({ fetchHats: remote([...HATS, SNOW_GLOBE]) });
    expect(cat.byId('snow_globe')?.name).toBe('Snow Globe');
    const cached = JSON.parse(await fs.readFile(cacheFile(), 'utf8'));
    expect(cached.hats.some((h: Hat) => h.id === 'snow_globe')).toBe(true);
  });

  it('keeps bundled hats the remote omits', async () => {
    const cat = await loadHatCatalog({ fetchHats: remote([]) });
    expect(cat.byId('santa_hat')).toBeDefined();
  });

  it('remote wins by id', async () => {
    const santa = { ...HATS.find(h => h.id === 'santa_hat')!, name: 'X' };
    const cat = await loadHatCatalog({ fetchHats: remote([santa]) });
    expect(cat.byId('santa_hat')!.name).toBe('X');
  });

  it('falls back to the cache when the fetch fails', async () => {
    await fs.writeFile(cacheFile(), JSON.stringify({ hats: [SNOW_GLOBE] }));
    const cat = await loadHatCatalog({ fetchHats: offline });
    expect(cat.byId('snow_globe')).toBeDefined();
  });

  it('falls back to bundled with no cache and no network', async () => {
    const cat = await loadHatCatalog({ fetchHats: offline });
    expect(cat.byId('santa_hat')).toBeDefined();
    expect(cat.byId('snow_globe')).toBeUndefined();
    expect(cat.all()).toHaveLength(HATS.length);
  });

  it('ignores a corrupt cache file', async () => {
    await fs.writeFile(cacheFile(), '{nope');
    const cat = await loadHatCatalog({ fetchHats: offline });
    expect(cat.byId('santa_hat')).toBeDefined();
  });

  it('drops malformed remote hats', async () => {
    const narrow = { ...SNOW_GLOBE, id: 'narrow', rows: SNOW_GLOBE.rows.map(r => r.slice(1)) };
    const badChannel = { ...SNOW_GLOBE, id: 'bad_channel', rows: [...SNOW_GLOBE.rows.slice(0, 9), '...ZZZZZ...'] };
    const badColour = { ...SNOW_GLOBE, id: 'bad_colour', variants: [{ A: 'red' }] };
    const cat = await loadHatCatalog({ fetchHats: remote([narrow, badChannel, badColour, SNOW_GLOBE]) });
    expect(cat.byId('narrow')).toBeUndefined();
    expect(cat.byId('bad_channel')).toBeUndefined();
    expect(cat.byId('bad_colour')).toBeUndefined();
    expect(cat.byId('snow_globe')).toBeDefined();
  });

  it('gives up on a hung fetch after the timeout', async () => {
    vi.useFakeTimers();
    const hung = (signal: AbortSignal) => new Promise<HatCatalogResponse>((_, reject) => {
      signal.addEventListener('abort', () => reject(new Error('aborted')));
    });
    const pending = loadHatCatalog({ fetchHats: hung });
    await vi.advanceTimersByTimeAsync(2000);
    const cat = await pending;
    expect(cat.byId('santa_hat')).toBeDefined();
  });

  it('still returns the fetched catalogue when the cache cannot be written', async () => {
    const file = path.join(home, 'not-a-dir');
    await fs.writeFile(file, 'x');
    process.env.TOKEN_DERBY_HOME = file;
    const cat = await loadHatCatalog({ fetchHats: remote([SNOW_GLOBE]) });
    expect(cat.byId('snow_globe')).toBeDefined();
  });
});

describe('isValidHat', () => {
  it('accepts every bundled hat', () => {
    expect(HATS.every(isValidHat)).toBe(true);
  });

  it('rejects a fractional or out-of-range anchor_x', () => {
    expect(isValidHat({ ...SNOW_GLOBE, anchor_x: 22.5 })).toBe(false);
    expect(isValidHat({ ...SNOW_GLOBE, anchor_x: 1e9 })).toBe(false);
    expect(isValidHat({ ...SNOW_GLOBE, anchor_x: -12 })).toBe(false);
  });

  it('rejects a missing or unknown rarity', () => {
    const { rarity: _r, ...noRarity } = SNOW_GLOBE as any;
    expect(isValidHat(noRarity)).toBe(false);
    expect(isValidHat({ ...SNOW_GLOBE, rarity: 'mythic' })).toBe(false);
  });

  it('rejects a falsy animation key, which renderers treat as animated', () => {
    expect(isValidHat({ ...SNOW_GLOBE, animation: null })).toBe(false);
  });
});
