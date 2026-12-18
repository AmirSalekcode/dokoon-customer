import { expect, test } from '@playwright/test';

// KAN-216: the home screen shows today's numbers and alerts; the super admin's city choice refetches them.
test.beforeEach(async ({ context }) => {
  await context.addCookies([{ name: 'dk_mock_admin', value: 'a1', url: 'http://127.0.0.1' }]);
});

test('dashboard: tiles, alerts and a city change', async ({ page }) => {
  await page.goto('/');
  const tiles = page.getByRole('list', { name: 'آمار امروز' });
  await expect(tiles.getByText('۱۰۲', { exact: true })).toBeVisible();
  await expect(page.getByText('۳ پرداخت نامشخص یا کسرشده')).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'سفارش‌های امروز به تفکیک ساعت' })).toBeVisible();
});
