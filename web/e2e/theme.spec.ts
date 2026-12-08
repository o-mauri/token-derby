import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect } from '@playwright/test';
import { EVENT_THEME, THEMES } from '../projects/ui/src/lib/theme/themes';
import { fakeApi, test } from './support/fake-api';

test('applies a saved theme before Angular starts', async ({ page, request }) => {
  // The pre-paint script resets the theme once per event; mark the current event as seen.
  const eventTag = /var eventTag = '([^']*)'/.exec(await (await request.get('/about')).text())?.[1] ?? '';
  await fakeApi(page, {});
  await page.addInitScript((tag) => {
    localStorage.setItem('td_theme', 'matrix');
    localStorage.setItem('td_theme_event', tag);
    document.addEventListener('DOMContentLoaded', () => {
      (window as unknown as { __themeAtDcl?: string }).__themeAtDcl = document.documentElement.dataset['theme'];
    });
  }, eventTag);
  await page.goto('/about');
  expect(await page.evaluate(() => (window as unknown as { __themeAtDcl?: string }).__themeAtDcl)).toBe('matrix');
});

// Each app's pre-paint script mirrors themes.ts, or a reload paints the wrong theme first.
for (const app of ['site', 'admin']) {
  test(`the ${app} pre-paint script matches the theme list and event`, () => {
    const html = readFileSync(resolve(`projects/${app}/src/index.html`), 'utf8');
    expect(html).toContain(`var eventTag = '${EVENT_THEME!.tag}'`);
    expect(html).toContain(`var eventTheme = '${EVENT_THEME!.id}'`);
    const allowed = /if \((\[[^\]]*\])\.indexOf\(t\)/.exec(html)?.[1] ?? '[]';
    expect(JSON.parse(allowed.replace(/'/g, '"'))).toEqual(THEMES.map((t) => t.id));
  });
}

test('flips a saved theme to the event theme once, then keeps the next choice', async ({ page }) => {
  await fakeApi(page, {});
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('td_theme', 'matrix');
    localStorage.setItem('td_theme_event', '2026-09-derby-reset');
  });
  await page.goto('/about');
  await expect(page.locator('html')).toHaveAttribute('data-theme', EVENT_THEME!.id);

  await page.evaluate(() => localStorage.setItem('td_theme', 'turf'));
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'turf');
});
