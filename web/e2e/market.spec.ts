import { expect } from '@playwright/test';
import { fakeApi, test } from './support/fake-api';
import { MARKET_CODE, MARKET_ORG, PREVIEW_JOIN_CODE, PREVIEW_ORG, marketRoutes, notFound, orgRoutes } from './support/fixtures';

test.beforeEach(({ isMobile }) => test.skip(isMobile, 'behaviour runs on desktop'));

test('the board renders from the race markets', async ({ page }) => {
  await fakeApi(page, marketRoutes());
  await page.goto(`/market/${MARKET_ORG}/${MARKET_CODE}`);
  await expect(page.locator('[data-page="market-board"] td-market-row').first()).toBeVisible();
  await expect(page.locator('td-loader')).toHaveCount(0);
  await expect(page.locator('td-market-row').first()).toContainText('s2d2');
});

test('a row opens its chart and Back returns to the board', async ({ page }) => {
  await fakeApi(page, marketRoutes());
  await page.goto(`/market/${MARKET_ORG}/${MARKET_CODE}`);
  await page.locator('td-market-row a').first().click();
  await expect(page).toHaveURL(new RegExp(`/market/${MARKET_ORG}/${MARKET_CODE}/[^/]+$`));
  await expect(page.locator('td-price-chart')).toBeVisible();
  await page.getByRole('link', { name: '← All markets' }).click();
  await expect(page).toHaveURL(new RegExp(`/market/${MARKET_ORG}/${MARKET_CODE}$`));
  await expect(page.locator('td-market-board')).toBeVisible();
});

test("the dashboard's market panel links to the race's market", async ({ page }) => {
  await fakeApi(page, orgRoutes());
  await page.goto(`/org/${PREVIEW_ORG}`);
  await expect(page.locator('td-market-panel')).toBeVisible();
  await page.locator('td-panel.market a').first().click();
  await expect(page).toHaveURL(new RegExp(`/market/${PREVIEW_ORG}/${PREVIEW_JOIN_CODE}$`));
});

test('an unknown org shows not-found naming it', async ({ page }) => {
  await fakeApi(page, { 'GET /api/organisations/Nope/races': notFound('ORG_NOT_FOUND') });
  await page.goto('/market/Nope');
  await expect(page.locator('td-not-found')).toContainText('Nope');
});
