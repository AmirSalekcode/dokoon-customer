import { expect, test } from '@playwright/test';

// KAN-135 (D-150): the mock API runs in the browser; the session is cookies only.
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('a cookie session opens a protected page and leaves nothing in web storage', async ({
  page,
  context,
  baseURL,
}) => {
  await context.addCookies([
    { name: 'dk_csrf', value: 'e2e', url: baseURL! },
    { name: 'dk_mock_sid', value: 'customer', url: baseURL! },
  ]);
  await page.goto('/orders');
  await expect(page.locator('[data-route="orders"]')).toBeVisible();
  await expect(page).toHaveURL(/\/orders$/);
  const keys = await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]);
  expect(keys.filter((k) => /session|token|auth/i.test(k))).toEqual([]);
});

test('an expired cookie session goes to login', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: 'dk_csrf', value: 'stale', url: baseURL! }]);
  await page.goto('/orders');
  await expect(page).toHaveURL(/\/login\?after=%2Forders$/);
});
