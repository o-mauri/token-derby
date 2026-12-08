import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ACHIEVEMENTS } from '@token-derby/shared';
import { SECRET_TEXT } from '../../src/achievements/secrets.js';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const SKIP = new Set(['node_modules', 'dist', '.angular', 'storybook-static', 'coverage']);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (SKIP.has(name)) return [];
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

// Secret text is served by the API only once earned, so no client source may hold it.
describe('secret achievement text', () => {
  it('has text for every secret in the registry', () => {
    const ids = ACHIEVEMENTS.filter((a) => a.secret).map((a) => a.id).sort();
    expect(Object.keys(SECRET_TEXT).sort()).toEqual(ids);
  });

  it.each(['web/projects', 'shared/src'])('appears nowhere under %s', (dir) => {
    const sources = files(join(ROOT, dir)).map((p) => [p, readFileSync(p, 'utf8')] as const);
    expect(sources.length).toBeGreaterThan(0);
    const hits = Object.values(SECRET_TEXT).flatMap(({ name, description }) =>
      sources.flatMap(([p, text]) => [name, description].filter((t) => text.includes(t)).map((t) => `${p}: ${t}`)));
    expect(hits).toEqual([]);
  });
});
