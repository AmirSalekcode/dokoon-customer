import { expect, test } from '@playwright/test';

// KAN-227: the super admin approves a Sheba change (reason + password) and rejects a dish photo with a reason.
test.beforeEach(async ({ context }) => {
  await context.addCookies([{ name: 'dk_mock_admin', value: 'a1', url: 'http://127.0.0.1' }]);
});

test('review queues: approve a Sheba change, reject a dish photo', async ({ page }) => {
  await page.goto('/sheba-requests');
  await page.getByRole('button', { name: 'تأیید شبای کافه باغ' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/دلیل/).fill('مدارک بانکی بررسی و تطبیق داده شد');
  await dialog.getByLabel(/رمز عبور/).fill('Dokoon@1405');
  await dialog.getByRole('button', { name: 'تأیید تغییر شبا' }).click();
  await expect(page.getByRole('button', { name: 'تأیید شبای کافه باغ' })).toHaveCount(0);

  await page.getByRole('button', { name: 'عکس غذاها' }).click();
  await page.getByRole('button', { name: 'رد عکس لاته' }).click();
  await page.getByRole('dialog').getByLabel('دلیل رد').fill('عکس تار است');
  await page.getByRole('dialog').getByRole('button', { name: 'رد عکس' }).click();
  await expect(page.getByRole('button', { name: 'رد عکس لاته' })).toHaveCount(0);
});
