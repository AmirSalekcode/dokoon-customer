import { expect, test, type Page } from '@playwright/test';

// KAN-209: three-step sign-in against the mock API (demo account of the prototype, mock builds only).
async function toPassword(page: Page, identifier: string) {
  await page.getByLabel('موبایل یا ایمیل').fill(identifier);
  await page.getByRole('button', { name: 'ادامه' }).click();
}

test('mobile or email → password → SMS code → back to the page asked for', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login\?after=%2F$/);
  await toPassword(page, '۰۹۱۳۰۰۰۰۰۰۱');
  await page.getByLabel('رمز عبور').fill('Dokoon@1405');
  await page.getByRole('button', { name: 'تأیید رمز' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'کد پیامک' })).toBeVisible();
  await expect(page.getByRole('button', { name: /ارسال دوباره‌ی کد تا/ })).toBeDisabled();
  await page.getByLabel('کد پیامک (۶ رقم)').fill('123456');
  await page.getByRole('button', { name: 'ورود' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'داشبورد' })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);

  await page.getByRole('button', { name: 'حساب کاربری امیر (مؤسس)' }).click();
  await expect(page.getByText('سوپر ادمین · founder@dokoon.app')).toBeVisible();
  await page.getByRole('menuitem', { name: 'خروج از حساب' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'ورود به پنل مدیریت' })).toBeVisible();
});

test('five wrong passwords lock sign-in for 15 minutes', async ({ page }) => {
  await page.goto('/login');
  await toPassword(page, 'someone@dokoon.app');
  for (let i = 1; i <= 4; i++) {
    await page.getByLabel('رمز عبور').fill(`wrong-pass-${i}`);
    await page.getByRole('button', { name: 'تأیید رمز' }).click();
    await expect(page.getByRole('alert')).toContainText('شناسه یا رمز عبور نادرست است');
  }
  await page.getByLabel('رمز عبور').fill('wrong-pass-5');
  await page.getByRole('button', { name: 'تأیید رمز' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'ورود قفل شد' })).toBeVisible();
  await expect(page.getByRole('timer')).toContainText('۱۵:۰۰');
});

test('an invalid mobile number is caught before the password step', async ({ page }) => {
  await page.goto('/login');
  await toPassword(page, '0912345');
  await expect(page.getByRole('alert')).toHaveText('شماره‌ی موبایل باید ۱۱ رقم باشد و با ۰۹ شروع شود.');
});
