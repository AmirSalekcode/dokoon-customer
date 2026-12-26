import { expect, test, type Page } from '@playwright/test';
import { BRAND } from '../src/brand/index';

const screen = (page: Page, id: string) => page.locator(`main[data-screen="${id}"]:not([hidden])`);

async function openHome(page: Page, { loggedIn = false } = {}) {
  await page.addInitScript((li) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    const set = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v));
    set('dk-consent', { version: 1, analytics: false, decidedAt: '2026-11-18' });
    set('dk-launch', { seenOnboarding: true, cityId: 'shahreza' });
    if (li) set('dk-session', { accessToken: 'a', refreshToken: 'r', user: null });
  }, loggedIn);
  await page.goto('/');
  await expect(screen(page, 'home').locator('section').first()).toBeVisible();
}

async function openFromMenu(page: Page, label: string, id: string) {
  await screen(page, 'home').getByRole('button', { name: 'منو' }).click();
  await page.getByRole('button', { name: label }).click();
  await expect(screen(page, id)).toBeVisible();
  return screen(page, id);
}

test('support: FAQ, phone, new ticket → thread; back returns support then home (KAN-267)', async ({
  page,
}) => {
  // Fixed admin settings: no hours → the call is always offered (the mock's hours follow the real clock).
  await page.addInitScript(() =>
    localStorage.setItem('dk-mock-support', JSON.stringify({ workingHours: null })),
  );
  await openHome(page, { loggedIn: true });
  const sp = await openFromMenu(page, 'پشتیبانی و پرسش‌های متداول', 'support');
  await expect(sp.locator('a[href="tel:03153000000"]').first()).toBeVisible();
  const q = sp.getByRole('button', { name: 'پرداخت چگونه انجام می‌شود؟' });
  await q.click();
  await expect(q).toHaveAttribute('aria-expanded', 'true');
  await expect(sp.getByRole('list', { name: 'تیکت‌های من' }).getByRole('button')).toHaveCount(2);
  await sp.getByRole('button', { name: 'ثبت تیکت جدید' }).click();
  const nt = screen(page, 'newticket');
  await nt.getByRole('radio', { name: 'سایر' }).click();
  await nt.getByLabel('پیام').fill('<b>سلام</b> از e2e');
  await nt.getByRole('button', { name: 'ثبت تیکت' }).click();
  const tk = screen(page, 'ticket');
  await expect(tk.getByText('<b>سلام</b> از e2e')).toBeVisible();
  await expect(tk.getByText('ثبت شد')).toBeVisible();
  expect(await page.evaluate(() => document.scrollingElement!.scrollWidth)).toBeLessThanOrEqual(390);
  await page.goBack();
  await expect(screen(page, 'support')).toBeVisible();
  await expect(
    screen(page, 'support').getByRole('list', { name: 'تیکت‌های من' }).getByRole('button'),
  ).toHaveCount(3);
  await page.goBack();
  await expect(screen(page, 'home')).toBeVisible();
});

test('support offline → offline ErrorPage; reconnect returns to support', async ({ page, context }) => {
  await openHome(page);
  await openFromMenu(page, 'پشتیبانی و پرسش‌های متداول', 'support');
  await context.setOffline(true);
  await expect(page.getByRole('heading', { name: 'اینترنت متصل نیست' })).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByRole('heading', { name: 'اینترنت متصل نیست' })).toHaveCount(0);
  await expect(
    screen(page, 'support').getByRole('button', { name: 'چطور سفارش را پیگیری کنم؟' }),
  ).toBeVisible();
});

test('social server 500 → e500 ErrorPage; retry reloads the list', async ({ page }) => {
  await openHome(page);
  await page.evaluate(() => localStorage.setItem('dk-mock-status', '500'));
  await screen(page, 'home').getByRole('button', { name: 'منو' }).click();
  await page.getByRole('button', { name: 'شبکه‌های اجتماعی' }).click();
  await expect(page.getByRole('heading', { name: 'مشکلی در سرور پیش آمده' })).toBeVisible({
    timeout: 10_000,
  });
  await page.evaluate(() => localStorage.removeItem('dk-mock-status'));
  await page.getByRole('button', { name: 'تلاش دوباره' }).click();
  await expect(screen(page, 'social').getByRole('button', { name: 'دنبال کردن اینستاگرام' })).toBeVisible();
});

test('invite: guest is sent to login', async ({ page }) => {
  await openHome(page);
  const inv = await openFromMenu(page, 'دعوت از دوستان', 'invite');
  await inv.getByRole('button', { name: 'ورود یا ثبت‌نام' }).click();
  await expect(screen(page, 'login')).toBeVisible();
});

test('invite: code and actions for a logged-in user', async ({ page }) => {
  await openHome(page, { loggedIn: true });
  const inv = await openFromMenu(page, 'دعوت از دوستان', 'invite');
  await expect(inv.getByText('DOKOON-AMIR')).toBeVisible();
  await expect(inv.getByRole('button', { name: 'کپی کد دعوت' })).toBeVisible();
  await expect(inv.getByRole('button', { name: 'ارسال برای دوستان' })).toBeVisible();
});

test('rateapp: stars required, thanks after sending, back returns home', async ({ page }) => {
  await openHome(page, { loggedIn: true });
  const ra = await openFromMenu(page, `امتیاز دادن به ${BRAND.name}`, 'rateapp');
  const send = ra.getByRole('button', { name: 'ثبت امتیاز' });
  await expect(send).toBeDisabled();
  await ra.getByRole('radio', { name: '۴ ستاره' }).click();
  await send.click();
  await expect(ra.getByRole('heading', { name: 'ممنون از امتیاز شما' })).toBeVisible();
  await ra.getByRole('button', { name: 'بازگشت', exact: true }).last().click();
  await expect(screen(page, 'home')).toBeVisible();
});

test('no horizontal scroll on the four screens at 390 wide', async ({ page }) => {
  await openHome(page, { loggedIn: true });
  for (const [label, id] of [
    ['پشتیبانی و پرسش‌های متداول', 'support'],
    ['دعوت از دوستان', 'invite'],
    ['شبکه‌های اجتماعی', 'social'],
    [`امتیاز دادن به ${BRAND.name}`, 'rateapp'],
  ] as const) {
    await openFromMenu(page, label, id);
    await expect(screen(page, id).locator('h2').first()).toBeVisible();
    expect(await page.evaluate(() => document.scrollingElement!.scrollWidth)).toBeLessThanOrEqual(390);
    await page.goBack();
    await expect(screen(page, 'home')).toBeVisible();
  }
});

test('apply (restaurant): validation, Persian digits, success message, back returns home', async ({
  page,
}) => {
  await openHome(page);
  const ap = await openFromMenu(page, 'ثبت‌نام رستوران', 'apply');
  await expect(ap.getByRole('heading', { level: 1, name: 'ثبت‌نام رستوران' })).toBeVisible();
  const send = ap.getByRole('button', { name: 'ثبت درخواست' });
  await ap.getByLabel('نام رستوران').fill('کافه نارنج');
  await ap.getByLabel('نام مالک').fill('سارا احمدی');
  await ap.getByLabel('آدرس رستوران').fill('شهرضا، خیابان امام');
  await ap.getByLabel('شماره‌ی تماس').fill('۰۸۱۲۱۲۳۴۵۶۷');
  await expect(ap.getByText('شماره نامعتبر است')).toBeVisible();
  await expect(send).toBeDisabled();
  await ap.getByLabel('شماره‌ی تماس').fill('۰۹۱۲۱۲۳۴۵۶۷');
  await expect(ap.getByLabel('شهر')).toHaveValue('shahreza');
  expect(await page.evaluate(() => document.scrollingElement!.scrollWidth)).toBeLessThanOrEqual(390);
  await send.click();
  await expect(ap.getByRole('heading', { name: 'درخواست شما ثبت شد' })).toBeVisible();
  await ap.getByRole('button', { name: 'بازگشت' }).click();
  await expect(screen(page, 'home')).toBeVisible();
});

test('apply (courier): own fields; system back returns home', async ({ page }) => {
  await openHome(page);
  const ap = await openFromMenu(page, 'همکاری با پیک', 'apply');
  await expect(ap.getByRole('heading', { level: 1, name: 'همکاری با پیک' })).toBeVisible();
  await ap.getByLabel('نوع وسیله‌ی نقلیه').selectOption('موتورسیکلت');
  await expect(ap.getByLabel('محدوده‌ی فعالیت')).toBeVisible();
  await page.goBack();
  await expect(screen(page, 'home')).toBeVisible();
});

test('track: «مشکل این سفارش» opens a ticket with this order and sends it (the old report is gone)', async ({
  page,
}) => {
  await openHome(page, { loggedIn: true });
  await page.getByRole('navigation', { name: 'منوی اصلی' }).getByRole('button', { name: 'حساب' }).click();
  await screen(page, 'account')
    .getByRole('button', { name: /^سفارش‌ها/ })
    .click();
  await screen(page, 'orders')
    .getByRole('button', { name: /سفارش ۱۰۲۵۴/ })
    .click();
  const track = screen(page, 'track');
  await expect(track.getByRole('button', { name: 'گزارش مشکل' })).toHaveCount(0);
  await track.getByRole('button', { name: 'مشکل این سفارش' }).click();
  const nt = screen(page, 'newticket');
  await expect(nt).toContainText('این تیکت برای سفارش ۱۰۲۵۴ ثبت می‌شود.');
  await nt.getByRole('radio', { name: 'سفارش دیر رسید' }).click();
  await nt.getByLabel('پیام').fill('یک ساعت دیر رسید');
  await nt.getByRole('button', { name: 'ثبت تیکت' }).click();
  await expect(screen(page, 'ticket')).toBeVisible();
});
