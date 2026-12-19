import { expect, test } from '@playwright/test';

// KAN-225: the super admin switches the kind tab, opens a document and rejects a request with a reason.
test.beforeEach(async ({ context }) => {
  await context.addCookies([{ name: 'dk_mock_admin', value: 'a1', url: 'http://127.0.0.1' }]);
});

test('requests: kind tab, document viewer, reject with a reason', async ({ page }) => {
  await page.goto('/requests/restaurants');
  await expect(page.getByRole('link', { name: 'بررسی مدارک رستوران گل‌سرخ' })).toBeVisible();
  await page.getByRole('button', { name: 'پیک‌ها' }).click();
  await expect(page.getByRole('link', { name: 'بررسی مدارک کیان صالحی' })).toBeVisible();
  await page.getByRole('button', { name: 'رستوران‌ها' }).click();
  await page.getByRole('link', { name: 'بررسی مدارک رستوران گل‌سرخ' }).click();

  await page.getByRole('button', { name: 'مشاهده‌ی پروانه‌ی کسب' }).click();
  await expect(page.getByRole('dialog').getByRole('img', { name: 'پروانه‌ی کسب' })).toBeVisible();
  await page.getByRole('button', { name: 'بستن' }).click();

  await page.getByRole('button', { name: 'رد درخواست' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('دلیل رد').fill('پروانه‌ی کسب خوانا نیست');
  await dialog.getByRole('button', { name: 'رد درخواست' }).click();
  await expect(page).toHaveURL(/\/requests\/restaurants$/);
  await expect(page.getByRole('link', { name: 'بررسی مدارک رستوران گل‌سرخ' })).toHaveCount(0);
});
