import { expect, test } from '@playwright/test';

// KAN-226: search a customer by a full phone typed with Persian digits, open the profile.
test.beforeEach(async ({ context }) => {
  await context.addCookies([{ name: 'dk_mock_admin', value: 'a1', url: 'http://127.0.0.1' }]);
});

test('customers: phone search with Persian digits and the profile', async ({ page }) => {
  await page.goto('/customers');
  await page.getByRole('searchbox').fill('۰۹۱۳۱۲۳۴۵۶۷');
  await expect(page.getByRole('link', { name: 'پروفایل حسین رضایی' })).toHaveCount(0);
  await page.getByRole('link', { name: 'پروفایل زهرا محمدی' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'زهرا محمدی' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'سفارش‌های اخیر' })).toBeVisible();
});
