import { expect, test, type BrowserContext, type Page } from '@playwright/test';

// KAN-145 (S4.3): sign-out with a confirmation; «back» and other tabs never show the signed-out user's pages.
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

async function signIn(page: Page, phone = '09131234567') {
  await page.goto('/login');
  await page.getByLabel('شماره‌ی موبایل').fill(phone);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await page.getByLabel('کد تأیید').fill('1234');
  await expect(page).toHaveURL(/\/$/);
}

/** «خروج از حساب» lives on the account page (design: the header name button opens it, D-190). */
async function openLogout(page: Page) {
  await page
    .getByRole('banner')
    .getByRole('link', { name: 'حساب کاربری' })
    .or(page.getByRole('banner').getByRole('link', { name: 'امیر', exact: true }))
    .click();
  await expect(page).toHaveURL(/\/account$/);
  await page.getByRole('main').getByRole('button', { name: 'خروج از حساب' }).click();
}

async function logOut(page: Page) {
  await openLogout(page);
  await expect(page.getByRole('alertdialog', { name: 'از حساب خارج می‌شوید؟' })).toBeVisible();
  await page.getByRole('alertdialog').getByRole('button', { name: 'خروج از حساب' }).click();
}

test('signing out asks first, empties the session and «back» shows the login, not the orders', async ({
  page,
}) => {
  await signIn(page);
  await page.goto('/orders');
  await expect(page.locator('[data-route="orders"]')).toBeVisible();
  await page.getByRole('banner').getByRole('link', { name: 'سبد خرید' }).click();

  await openLogout(page);
  await page.getByRole('alertdialog').getByRole('button', { name: 'انصراف' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page).toHaveURL(/\/account$/);

  await logOut(page);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('banner').getByRole('link', { name: 'ورود / ثبت‌نام' })).toBeVisible();
  const keys = await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]);
  expect(keys.filter((k) => /session|token|auth/i.test(k))).toEqual([]);

  await page.goBack(); // the account page (protected: the guard sends it to the login)
  await page.goBack(); // the cart
  await page.goBack(); // /orders
  await expect(page).toHaveURL(/\/login\?after=%2Forders$/);
});

test('signing out in one tab signs the other tab out', async ({
  page,
  context,
}: {
  page: Page;
  context: BrowserContext;
}) => {
  await signIn(page);
  const other = await context.newPage();
  await other.goto('/orders');
  await expect(other.locator('[data-route="orders"]')).toBeVisible();

  await logOut(page);
  await expect(other).toHaveURL(/\/login\?after=%2Forders$/);
});
