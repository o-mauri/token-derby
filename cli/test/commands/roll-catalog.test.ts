import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../src/api/endpoints.js', () => ({ listStable: vi.fn(), rollHat: vi.fn(), equipHat: vi.fn() }));
vi.mock('../../src/ui/reveal.js', () => ({ runReveal: vi.fn(async () => {}) }));
vi.mock('../../src/hats/catalog.js', async () => {
  const { liveCatalog } = await import('../hats/snow-globe.js');
  return { loadHatCatalog: vi.fn(async () => liveCatalog()) };
});

import { rollCommand } from '../../src/commands/roll.js';
import { listStable, rollHat } from '../../src/api/endpoints.js';
import { runReveal } from '../../src/ui/reveal.js';

const horse = {
  stable_horse_id: 'h1', name: 'Alpha',
  colors: { body: '#fff', mane: '#000', tail: '#000', saddle: '#f00' },
  created_at: '2026-01-01', xp: 0, last_rolled_level: 0,
};

let out: string[];
let errs: string[];
beforeEach(() => {
  vi.clearAllMocks();
  out = []; errs = [];
  Object.defineProperty(process.stdin, 'isTTY', { value: false, configurable: true });
  Object.defineProperty(process.stdout, 'isTTY', { value: false, configurable: true });
  vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => { out.push(a.join(' ')); });
  vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => { errs.push(a.join(' ')); });
  vi.mocked(listStable).mockResolvedValue({ horses: [horse] } as any);
});

describe('roll with the live hat catalogue', () => {
  it('reveals a hat the CLI was built without', async () => {
    vi.mocked(rollHat).mockResolvedValue({ result: 'hat', collected: { id: 'snow_globe', variant: 0 }, hat_index: 0, remaining_rolls: 0 } as any);
    expect(await rollCommand(['--horse', 'Alpha'])).toBe(0);
    expect(runReveal).toHaveBeenCalledWith(expect.objectContaining({ kind: 'hat', hat: expect.objectContaining({ id: 'snow_globe' }) }));
    expect(out.join('\n')).toContain('Snow Globe');
    expect(errs.join('\n')).not.toContain('catalog mismatch');
  });

  it('still reports a mismatch for an id unknown to the catalogue', async () => {
    vi.mocked(rollHat).mockResolvedValue({ result: 'hat', collected: { id: 'ghost_hat' }, hat_index: 0, remaining_rolls: 0 } as any);
    expect(await rollCommand(['--horse', 'Alpha'])).toBe(1);
    expect(errs.join('\n')).toContain('catalog mismatch');
  });
});
