import { expect, test } from '@playwright/test';

// KAN-136 (S2.3): error pages and offline.
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('an unknown path is the 404 page', async ({ page }) => {
  await page.goto('/no-such-page');
  await expect(page.getByRole('alert')).toContainText('۴۰۴');
  await page.getByRole('button', { name: 'بازگشت به خانه' }).click();
  await expect(page.locator('[data-route="home"]')).toBeVisible();
});

test('going offline shows the banner until the connection returns', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.locator('[data-route="home"]')).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByRole('status').filter({ hasText: 'اینترنت متصل نیست' })).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText('اینترنت متصل نیست')).toHaveCount(0);
});

test('a session the server cannot answer shows the 500 page, not the login', async ({
  page,
  context,
  baseURL,
}) => {
  await context.addCookies([
    { name: 'dk_csrf', value: 'e2e', url: baseURL! },
    { name: 'dk_mock_sid', value: 'customer', url: baseURL! },
  ]);
  await page.addInitScript(() => localStorage.setItem('dk-mock-status', '500'));
  await page.goto('/orders');
  await expect(page.getByRole('alert')).toContainText('۵۰۰');
  await expect(page).toHaveURL(/\/orders$/);
});
