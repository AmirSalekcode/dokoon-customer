import { BRAND } from '../src/brand/index';
import { readFileSync } from 'node:fs';
import { readXlsx } from '../src/test/xlsxRead';
import { axe, expect, SHARED_LIMITS, sideScroll, test } from './lib/fixtures';
import {
  CheckoutPage,
  CUSTOMER_PHONE,
  FoodSheet,
  Header,
  LoginPage,
  OWNER_PHONE,
  PanelPage,
} from './lib/pages';

/**
 * KAN-177 (S13.1): the site end to end, one journey per flow of START_PROMPT_SITE §3, at 390 / 768 / 1280
 * (the three projects of playwright.site.config.ts). The screen specs keep the detailed cases; these follow a
 * person from the first page to the end of the task.
 */

test.describe('1 · sign-in and role', () => {
  test('a customer signs in, is named in the header, and confirms the role', async ({ page }) => {
    const login = new LoginPage(page);
    await page.goto('/');
    await page.getByRole('banner').getByRole('link', { name: 'ورود / ثبت‌نام' }).click();
    await login.signIn('۰۹۱۳۱۲۳۴۵۶۷');
    await expect(page).toHaveURL(/\/$/);
    const header = new Header(page);
    await expect(header.greeting('امیر')).toBeVisible();

    await header.openAccount('امیر');
    // The design has no role link in the header (D-190); the role page is still reachable by its URL.
    await page.goto('/setup');
    await expect(page.getByRole('radio', { name: /مشتری/ })).toBeChecked();
    expect(await axe(page)).toEqual([]);
    await page.getByRole('button', { name: 'ادامه' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(header.greeting('امیر')).toBeVisible();
  });

  test('an owner number signed in as a customer corrects the role and reaches the panel', async ({
    page,
  }) => {
    const login = new LoginPage(page);
    await login.open();
    await login.signIn(OWNER_PHONE);
    await expect(page).toHaveURL(/\/setup\/role-mismatch$/);
    await page.getByRole('button', { name: 'ورود به پنل رستوران' }).click();
    await expect(page).toHaveURL(/\/login\?after=%2Fpanel$/);
    await expect(page.getByRole('radio', { name: 'رستوران‌دار هستم' })).toBeChecked();
    await login.signIn(OWNER_PHONE);
    await expect(page).toHaveURL(/\/panel$/);
    await expect(page.getByRole('button', { name: 'شروع شیفت و فعال‌سازی صدا' })).toBeVisible();
  });
});

test('2 · search → restaurant menu → food options → cart', async ({ page }) => {
  await page.goto('/');
  await page.goto('/search');
  await page.getByRole('main').getByRole('searchbox').fill('کباب');
  await expect(page).toHaveURL(/\/search\?q=/);
  await page.getByRole('region', { name: 'غذاها' }).getByRole('button').first().click();
  await expect(page).toHaveURL(/\/r\/[^?]+\?food=/);
  const restaurant = page.url().replace(/\?.*$/, '');

  await new FoodSheet(page).addWithFirstOptions();
  // Closing the food sheet takes its overlay out of the URL; the restaurant page stays.
  await expect(page).toHaveURL(restaurant);
  await expect(new Header(page).cart('۱')).toBeVisible();
  expect(await sideScroll(page)).toBeLessThanOrEqual(0);
  expect(await axe(page, SHARED_LIMITS)).toEqual([]);

  await new Header(page).cart('۱').click();
  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test.describe('3 · cart → address → checkout → payment', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/r/naghsh?food=n1');
    await new FoodSheet(page).addWithFirstOptions();
    await page.goto('/cart');
    const checkout = new CheckoutPage(page);
    await checkout.fromCart();
    await checkout.addAddress();
  });

  test('online payment fails, the cart is kept, the retry is paid', async ({ page }) => {
    const checkout = new CheckoutPage(page);
    await checkout.placeOnline('fail');
    await expect(page.getByRole('heading', { name: 'پرداخت ناموفق بود' })).toBeVisible();
    await page.getByRole('button', { name: 'تلاش دوباره' }).click();
    await checkout.gateway('ok');
    await expect(page.getByText('پرداخت موفق', { exact: true })).toBeVisible();
    await expect(new Header(page).cart('۱')).toHaveCount(0);
    expect(await axe(page, SHARED_LIMITS)).toEqual([]);
  });

  test('4 · a cash order is tracked and canceled', async ({ page }) => {
    await new CheckoutPage(page).placeCash();
    await page.getByRole('button', { name: 'پیگیری سفارش' }).click();
    await expect(page).toHaveURL(/\/orders\/[^/]+$/);
    const track = page.url();
    const status = page.locator('[data-route="track"]').getByRole('status');
    await expect(status).toHaveText('سفارش ثبت شد');
    await expect(page.getByRole('list', { name: 'مراحل سفارش' })).toBeVisible();
    expect(await sideScroll(page)).toBeLessThanOrEqual(0);

    await page.getByRole('button', { name: 'لغو سفارش' }).click();
    await page.getByRole('radio', { name: 'اشتباه سفارش دادم' }).click();
    await page.getByRole('button', { name: 'تأیید لغو سفارش' }).click();
    await expect(page).toHaveURL(track);
    await expect(status).toHaveText('سفارش لغو شد');

    // The order list has it, and back from the list returns to the order.
    await page.goto('/orders');
    await expect(page.locator('[data-route="orders"]')).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(track);
  });
});

test('5 · panel: shift, accept a new order, make a dish unavailable, download the Excel report', async ({
  page,
}) => {
  const panel = new PanelPage(page);
  await panel.signIn();
  await panel.startShift();

  await panel.receiveOrder();
  const alert = page.getByRole('alertdialog');
  await expect(alert.getByRole('heading', { name: 'سفارش جدید!' })).toBeVisible();
  await alert.getByRole('button', { name: 'پذیرش سفارش' }).click();
  const prep = page.getByRole('dialog', { name: 'زمان آماده‌سازی' });
  await prep.getByRole('button', { name: /^۲۰/ }).click();
  await prep.getByRole('button', { name: 'تأیید و پذیرش سفارش' }).click();
  await expect(page.getByText('سفارش پذیرفته شد')).toBeVisible();

  await panel.nav('منو').click();
  await expect(page).toHaveURL(/\/panel\/menu$/);
  const dish = page.getByRole('switch', { name: 'موجود بودن چلوکباب کوبیده' });
  await dish.click();
  await expect(dish).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByText('«چلوکباب کوبیده» ناموجود شد')).toBeVisible();

  await panel.nav('گزارش‌ها').click();
  await expect(page).toHaveURL(/\/panel\/reports$/);
  await page.getByLabel('دوره‌ی فایل اکسل').selectOption('week');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'دریافت اکسل گزارش' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(
    new RegExp(String.raw`^${BRAND.slug}-report-week-\d{4}-\d{2}-\d{2}\.xlsx$`),
  );
  const sheets = readXlsx(new Uint8Array(readFileSync((await file.path())!)));
  expect(sheets.map((s) => s.name)).toEqual(['خلاصه', 'تفکیک', 'پرفروش‌ها', 'سفارش‌ها']);
  expect(await sideScroll(page)).toBeLessThanOrEqual(0);
});

test.describe('6 · error pages', () => {
  test('404: an unknown address, and the way home', async ({ page }) => {
    await page.goto('/no-such-page');
    await expect(page.getByRole('alert')).toContainText('۴۰۴');
    expect(await axe(page)).toEqual([]);
    await page.getByRole('button', { name: 'بازگشت به خانه' }).click();
    await expect(page.locator('[data-route="home"]')).toBeVisible();
  });

  test('500: the server fails, the page says so and keeps the address', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('dk-mock-status', '500'));
    await page.goto('/restaurants');
    await expect(page.getByText(/۵۰۰|مشکلی در سرور/).first()).toBeVisible();
    await expect(page).toHaveURL(/\/restaurants$/);
  });

  test('offline: the banner comes and goes with the connection', async ({ page, context }) => {
    await page.goto('/');
    await expect(page.locator('[data-route="home"]')).toBeVisible();
    await context.setOffline(true);
    await expect(page.getByRole('status').filter({ hasText: 'اینترنت متصل نیست' })).toBeVisible();
    await context.setOffline(false);
    await expect(page.getByText('اینترنت متصل نیست')).toHaveCount(0);
  });

  test('401: a session that ended on the server goes to login and comes back', async ({ page, context }) => {
    const login = new LoginPage(page);
    await login.open('/orders');
    await login.signIn(CUSTOMER_PHONE);
    await expect(page.locator('[data-route="orders"]')).toBeVisible();
    await context.clearCookies();
    await page.goto('/account');
    await expect(page).toHaveURL(/\/login\?after=%2Faccount$/);
    await login.signIn(CUSTOMER_PHONE);
    await expect(page).toHaveURL(/\/account$/);
  });
});
