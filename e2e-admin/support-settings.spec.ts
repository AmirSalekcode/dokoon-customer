import { expect, test } from '@playwright/test';

// KAN-244: the super admin clears the support phone (call buttons hide in the apps) and saves with reason + password.
test.beforeEach(async ({ context }) => {
  await context.addCookies([{ name: 'dk_mock_admin', value: 'a1', url: 'http://127.0.0.1' }]);
});

test('support settings: empty the phone and save through the risky dialog', async ({ page }) => {
  await page.goto('/support-settings');
  const phone = page.getByLabel('تلفن پشتیبانی');
  await expect(phone).not.toHaveValue('');
  await phone.fill('');
  await page.getByRole('button', { name: 'ذخیره‌ی تنظیمات' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/دلیل/).fill('شماره‌ی قدیمی از رده خارج شد');
  await dialog.getByLabel(/رمز عبور/).fill('Dokoon@1405');
  await dialog.getByRole('button', { name: 'ذخیره' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByLabel('تلفن پشتیبانی')).toHaveValue('');
});
