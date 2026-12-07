import { type Page } from '@playwright/test';
import { axe, expect, test } from './lib/fixtures';

// KAN-166 (S9.4): the account page of the owner panel — masked Sheba, change with a fresh code, sign out.
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

async function openAccount(page: Page) {
  await page.goto('/login?after=%2Fpanel%2Faccount');
  await page.getByRole('radio', { name: 'رستوران‌دار هستم' }).check();
  await page.getByLabel('شماره‌ی موبایل').fill('09130000001');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await page.getByLabel('کد تأیید').fill('1234');
  await expect(page).toHaveURL(/\/panel\/account$/);
  await expect(page.getByRole('button', { name: 'خروج از حساب' })).toBeVisible();
}

/** A full Sheba (IR + 24 digits, ASCII or Persian, any spacing) anywhere in the page's text. */
const fullShebaInPage = (page: Page) =>
  page.evaluate(() => /IR\s?([0-9۰-۹]\s?){24}/.test(document.body.innerText));

// KAN-190 (D-188): the panel has the dark switch on the account page and in its header.
test('the account page lists its sections and switches to dark mode', async ({ page }) => {
  await openAccount(page);
  for (const t of ['ساعت کاری', 'تنظیمات تحویل و پرداخت', 'اطلاعات رستوران', 'اعلان‌ها', 'راهنما و پشتیبانی'])
    await expect(page.getByRole('button', { name: new RegExp(t) })).toBeVisible();
  await page.locator('#panel-stage').getByRole('switch', { name: 'حالت تیره' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('header').getByRole('switch', { name: 'حالت تیره' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  expect(await axe(page)).toEqual([]);
});

test('Sheba is masked and changes only with a fresh SMS code, then waits for review', async ({ page }) => {
  await openAccount(page);
  await page.getByRole('button', { name: /اطلاعات رستوران/ }).click();
  await expect(page).toHaveURL(/\/panel\/settings$/);
  await expect(page.getByText(/\*\*\*\*/)).toBeVisible();
  expect(await fullShebaInPage(page)).toBe(false);

  await page.getByRole('button', { name: 'درخواست تغییر شبا' }).click();
  await page.getByLabel('شماره‌ی شبای تازه').fill('IR062960000000100324200001');
  await page.getByLabel('شماره‌ی موبایل مدیر').fill('09130000001');
  // Nothing is sent before the code: the submit button does not exist yet.
  await expect(page.getByRole('button', { name: 'ثبت درخواست تغییر شبا' })).toHaveCount(0);
  await page.getByRole('button', { name: 'ارسال کد تأیید' }).click();
  await page.getByLabel('کد تأیید پیامکی').fill('1234');
  await page.getByRole('button', { name: 'ثبت درخواست تغییر شبا' }).click();
  await expect(page.getByRole('button', { name: 'تغییر شبا در حال بررسی است' })).toBeDisabled();
  expect(await fullShebaInPage(page)).toBe(false);
});

test('commission is read-only on the settlement page', async ({ page }) => {
  await openAccount(page);
  await page.getByRole('navigation', { name: 'بخش‌های پنل' }).getByRole('link', { name: 'گزارش‌ها' }).click();
  await expect(page).toHaveURL(/\/panel\/reports$/);
  await expect(page.getByRole('spinbutton', { name: /کمیسیون/ })).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: /کمیسیون/ })).toHaveCount(0);
});

test('sign out asks first; cancel stays, confirm leaves the panel', async ({ page }) => {
  await openAccount(page);
  await page.getByRole('button', { name: 'خروج از حساب' }).click();
  const dlg = page.getByRole('alertdialog', { name: 'از حساب خارج می‌شوید؟' });
  await dlg.getByRole('button', { name: 'انصراف' }).click();
  await expect(page).toHaveURL(/\/panel\/account$/);
  await page.getByRole('button', { name: 'خروج از حساب' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'خروج' }).click();
  await expect(page).toHaveURL(/\/$/);
});
