import { expect, test } from '@playwright/test';

// KAN-220: payments list, detail with the masked card, gateway inquiry.
test.beforeEach(async ({ context }) => {
  await context.addCookies([{ name: 'dk_mock_admin', value: 'a1', url: 'http://127.0.0.1' }]);
});

test('payments: open a pending payment and ask the gateway', async ({ page }) => {
  await page.goto('/payments');
  await page.getByRole('link', { name: 'بررسی پرداخت P-1041' }).click();
  await expect(page.getByRole('heading', { level: 2, name: /P-1041/ })).toBeVisible();
  await expect(page.getByText('فقط همین کارت')).toBeVisible();
  await page.getByRole('button', { name: 'استعلام از درگاه' }).click();
  await expect(page.getByText(/درگاه هنوز پاسخ نداده؛/)).toBeVisible();
  await page.getByRole('button', { name: 'استعلام از درگاه' }).click();
  await expect(page.getByText(/سفارش بعد از تأیید پرداخت/)).toBeVisible();
});
