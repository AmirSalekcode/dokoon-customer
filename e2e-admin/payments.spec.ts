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

// KAN-221: refund goes to the same card only; the form has no other card/account field.
test('payments: refund dialog shows the same card read-only and asks reason + password', async ({ page }) => {
  await page.goto('/payment?id=P-1042');
  await page.getByRole('button', { name: 'بازپرداخت به همان کارت' }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByText('ZB-884102')).toBeVisible();
  await expect(dlg.getByLabel(/شبا|حساب/)).toHaveCount(0);
  await dlg.getByLabel('دلیل بازپرداخت').selectOption('late');
  await dlg.getByRole('button', { name: 'ادامه' }).click();
  await expect(page.getByLabel(/رمز عبور/)).toBeVisible();
});

// KAN-222: mismatches and the rules page.
test('payments: mismatch list links to the payment, rules page is readable', async ({ page }) => {
  await page.goto('/payments/mismatches');
  await expect(page.getByText('کسر شد ولی سفارش ثبت نشد').first()).toBeVisible();
  await page.getByRole('link', { name: 'پرداخت P-2001' }).click();
  await expect(page.getByRole('heading', { level: 2, name: /P-2001/ })).toBeVisible();
  await page.goto('/payments/rules');
  await expect(page.getByText('۷. پرداخت تکراری')).toBeVisible();
});
