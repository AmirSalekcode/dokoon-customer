import { expect, test, type Page } from '@playwright/test';

// KAN-159 (S8.1): the owner panel as a website — dark sticky header, full menu on every width.
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

async function signInAsOwner(page: Page) {
  await page.goto('/login?after=%2Fpanel');
  await page.getByRole('radio', { name: 'رستوران‌دار هستم' }).check();
  await page.getByLabel('شماره‌ی موبایل').fill('09130000001');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await page.getByLabel('کد تأیید').fill('1234');
  await expect(page).toHaveURL(/\/panel$/);
}

test('every menu item is visible without a hidden menu, and the header stays on top', async ({ page }) => {
  await signInAsOwner(page);
  const nav = page.getByRole('navigation', { name: 'بخش‌های پنل' });
  for (const label of ['سفارش‌ها', 'منو', 'گزارش‌ها', 'حساب و تنظیمات']) {
    const link = nav.getByRole('link', { name: label });
    await expect(link).toBeVisible();
    const box = await link.boundingBox();
    const view = page.viewportSize()!;
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(view.width);
  }
  await expect(
    page.locator('[data-app="restaurant"] > header').getByRole('img', { name: 'دکون' }),
  ).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'بخش‌های پنل' }).getByRole('link', { name: 'سفارش‌ها' }),
  ).toHaveAttribute('aria-current', 'page');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(
    await page.locator('[data-app="restaurant"] > header').evaluate((el) => getComputedStyle(el).position),
  ).toBe('sticky');
});

test('the menu moves between sections and the back button returns', async ({ page }) => {
  await signInAsOwner(page);
  const nav = page.getByRole('navigation', { name: 'بخش‌های پنل' });
  await nav.getByRole('link', { name: 'گزارش‌ها' }).click();
  await expect(page).toHaveURL(/\/panel\/reports$/);
  await expect(nav.getByRole('link', { name: 'گزارش‌ها' })).toHaveAttribute('aria-current', 'page');
  await page.goBack();
  await expect(page).toHaveURL(/\/panel$/);
  await expect(nav.getByRole('link', { name: 'سفارش‌ها' })).toHaveAttribute('aria-current', 'page');
});

test('the panel has no public footer or green', async ({ page }) => {
  await signInAsOwner(page);
  await expect(page.getByRole('contentinfo')).toHaveCount(0);
  const bg = await page
    .locator('[data-app="restaurant"] > header')
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(bg).toBe('rgb(31, 26, 23)');
});
