import { BRAND } from '../src/brand/index';
import { expect, test } from '@playwright/test';

// KAN-215: the super admin opens «گزارش فعالیت», filters it and takes an Excel file (logged first).
test.beforeEach(async ({ context }) => {
  await context.addCookies([{ name: 'dk_mock_admin', value: 'a1', url: 'http://127.0.0.1' }]);
});

test('activity log: filter by action and export to Excel', async ({ page }) => {
  await page.goto('/log');
  await expect(page.getByRole('heading', { level: 1, name: 'گزارش فعالیت' })).toBeVisible();
  await page.getByRole('combobox', { name: 'اقدام' }).selectOption('EXPORT');
  await expect(page).toHaveURL(/\?action=EXPORT$/);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'خروجی اکسل' }).click();
  expect((await download).suggestedFilename()).toMatch(
    new RegExp(String.raw`^${BRAND.slug}-admin-audit-\d{4}-\d{2}-\d{2}\.xlsx$`),
  );
  await expect(page.getByText('فایل اکسل آماده شد و در گزارش فعالیت ثبت شد.')).toBeVisible();
});
