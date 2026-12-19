import { expect, test } from '@playwright/test';

// KAN-224: the super admin filters online couriers, opens a profile and sees the documents.
test.beforeEach(async ({ context }) => {
  await context.addCookies([{ name: 'dk_mock_admin', value: 'a1', url: 'http://127.0.0.1' }]);
});

test('couriers: online filter in the URL and the profile documents', async ({ page }) => {
  await page.goto('/couriers?status=online');
  await expect(page.getByRole('link', { name: 'پروفایل رضا کاظمی' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'پروفایل مهدی صالحی' })).toHaveCount(0);
  await page.getByRole('link', { name: 'پروفایل رضا کاظمی' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'رضا کاظمی' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'مدارک' })).toBeVisible();
});
