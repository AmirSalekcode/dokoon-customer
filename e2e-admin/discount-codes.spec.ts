import { expect, test } from '@playwright/test';

// KAN-233: the admin makes a campaign code (server-computed share preview), then filters the personal refund codes.
test.beforeEach(async ({ context }) => {
  await context.addCookies([{ name: 'dk_mock_admin', value: 'a1', url: 'http://127.0.0.1' }]);
});

test('discount codes: create with a preview, filter the personal refund codes', async ({ page }) => {
  await page.goto('/discount-codes');
  await page.getByRole('button', { name: 'کد جدید' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('کد', { exact: true }).fill('nowruz15');
  await dialog.getByLabel('مقدار').fill('15');
  await expect(dialog.getByRole('table', { name: 'پیش‌نمایش سهم‌ها' })).toBeVisible();
  const days = dialog.getByRole('group', { name: 'روز انقضا' });
  await days.locator('button:not([disabled]):not([aria-label*="ماه"])').last().click();
  await dialog.getByRole('button', { name: 'ساخت کد' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('table', { name: 'کدهای تخفیف' }).getByText('NOWRUZ15')).toBeVisible();

  await page.getByLabel('نمایش').selectOption('PERSONAL_REFUND');
  await expect(page.getByText('REF8K2QX')).toBeVisible();
  await expect(page.getByText('YALDA20')).toHaveCount(0);
});
