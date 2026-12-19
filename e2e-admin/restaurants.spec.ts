import { expect, test } from '@playwright/test';

// KAN-223: the super admin finds a restaurant, suspends it with reason + password, and sees the new status.
test.beforeEach(async ({ context }) => {
  await context.addCookies([{ name: 'dk_mock_admin', value: 'a1', url: 'http://127.0.0.1' }]);
});

test('restaurants: search, suspend through the risky dialog, open the profile', async ({ page }) => {
  await page.goto('/restaurants');
  await page.getByRole('searchbox').fill('ناپل');
  await expect(page.getByRole('button', { name: 'تعلیق پیتزا ناپل' })).toBeVisible();
  await page.getByRole('button', { name: 'تعلیق پیتزا ناپل' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/دلیل/).fill('درخواست رسمی مالک رستوران');
  await dialog.getByLabel(/رمز عبور/).fill('Dokoon@1405');
  await dialog.getByRole('button', { name: 'تعلیق رستوران' }).click();
  await expect(page.getByRole('button', { name: 'فعال‌سازی پیتزا ناپل' })).toBeVisible();

  await page.getByRole('link', { name: 'پروفایل پیتزا ناپل' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'پیتزا ناپل' })).toBeVisible();
  await page.getByRole('tab', { name: 'کمیسیون' }).click();
  await expect(page.getByText('۱۰٪ از کل مبلغ با هزینه‌ی ارسال')).toBeVisible();
});
