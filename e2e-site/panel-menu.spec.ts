import { expect, test, type Page } from '@playwright/test';

// KAN-163 (S9.1): the menu as a website page — search, instant availability, categories.
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

async function openMenu(page: Page) {
  await page.goto('/login?after=%2Fpanel%2Fmenu');
  await page.getByRole('radio', { name: 'رستوران‌دار هستم' }).check();
  await page.getByLabel('شماره‌ی موبایل').fill('09130000001');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await page.getByLabel('کد تأیید').fill('1234');
  await expect(page).toHaveURL(/\/panel\/menu$/);
  await expect(page.getByRole('list', { name: 'غذاهای منو' })).toBeVisible();
}

const rows = (page: Page) => page.getByRole('list', { name: 'غذاهای منو' }).getByRole('listitem');

test('a dish is made unavailable from the menu page', async ({ page }) => {
  await openMenu(page);
  await expect(
    page.getByRole('navigation', { name: 'بخش‌های پنل' }).getByRole('link', { name: 'منو' }),
  ).toHaveAttribute('aria-current', 'page');
  const sw = page.getByRole('switch', { name: 'موجود بودن چلوکباب کوبیده' });
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByText('«چلوکباب کوبیده» ناموجود شد')).toBeVisible();
});

test('the search box narrows the dishes by name', async ({ page }) => {
  await openMenu(page);
  await expect(rows(page)).toHaveCount(7);
  await page.getByLabel('جست‌وجو در غذاهای منو').fill('کباب');
  await expect(rows(page)).toHaveCount(3);
  await page.getByLabel('جست‌وجو در غذاهای منو').fill('پیتزا');
  await expect(page.getByText('غذایی با این نام پیدا نشد')).toBeVisible();
});

test('categories open as their own step and back returns to the menu page', async ({ page }) => {
  await openMenu(page);
  await page.getByRole('button', { name: 'مدیریت دسته‌ها' }).click();
  await expect(page.getByRole('heading', { name: 'دسته‌بندی‌های منو' })).toBeVisible();
  await page.getByRole('button', { name: 'افزودن دسته' }).click();
  await page.getByLabel('دسته‌ی تازه').fill('دسر');
  await page.getByRole('button', { name: 'ذخیره‌ی دسته‌ها' }).click();
  await expect(page.getByRole('tab', { name: 'دسر' })).toBeVisible();
  await expect(page).toHaveURL(/\/panel\/menu$/);
});

test('no horizontal scroll and three columns on a wide desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openMenu(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const cols = await page
    .getByRole('list', { name: 'غذاهای منو' })
    .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
  expect(cols).toBe(3);
});
