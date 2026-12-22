import { expect, test, type Page } from '@playwright/test';

// KAN-275 (D-246): the «پیکی پیدا نشد» card on tracking, at 390 px, light and dark,
// and the offline state. The mock serves it with localStorage `dk-mock-dispatch=not-found`.
const screen = (page: Page, id: string) => page.locator(`main[data-screen="${id}"]:not([hidden])`);

async function placeOrder(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript(
    ({ theme }) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      const set = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v));
      set('dk-consent', { version: 1, analytics: false, decidedAt: '2026-11-18' });
      set('dk-launch', { seenOnboarding: true, cityId: 'shahreza' });
      set('dk-session', { accessToken: 'a', refreshToken: 'r', user: null });
      localStorage.setItem('dk-theme', theme);
      set('dk-cart', {
        restaurant: { id: 'naghsh', name: 'کباب‌سرای نقش‌جهان' },
        lines: [{ lineId: 'n2', foodId: 'n2', title: 'کباب برگ', unitPrice: 420000, qty: 1, options: [] }],
        note: '',
        promoCode: '',
      });
      set('dk-mock-db', {
        addresses: [
          {
            id: 'a1',
            title: 'خانه',
            fullText: 'شهرضا، خیابان امام، کوچه‌ی ۱۲',
            location: { lat: 32.0089, lng: 51.8668 },
            recipientName: 'امیر',
            recipientPhone: '09131234567',
            inZone: true,
          },
        ],
        orders: [],
        seq: 1,
      });
      localStorage.setItem('dk-mock-dispatch', 'not-found');
      localStorage.setItem('dk-mock-step-ms', '1200');
    },
    { theme },
  );
  await page.goto('/');
  await page.getByRole('navigation', { name: 'منوی اصلی' }).getByRole('button', { name: /سبد/ }).click();
  await screen(page, 'cart')
    .getByRole('button', { name: /ادامه و تکمیل سفارش/ })
    .click();
  const co = screen(page, 'checkout');
  await co.getByRole('radio', { name: /پرداخت نقدی به پیک/ }).click();
  await co.getByRole('button', { name: /^ثبت سفارش/ }).click();
  await screen(page, 'paid').getByRole('button', { name: 'پیگیری سفارش' }).click();
  return screen(page, 'track');
}

for (const theme of ['light', 'dark'] as const) {
  test(`${theme}: the three-option card fits 390 px; WAIT closes it`, async ({ page }) => {
    const track = await placeOrder(page, theme);
    const card = track.getByRole('heading', { name: 'پیکی پیدا نشد' });
    await expect(card).toBeVisible({ timeout: 40_000 });
    await expect(track.getByRole('button', { name: 'منتظر می‌مانم' })).toBeVisible();
    await expect(track.getByRole('button', { name: 'خودم حضوری تحویل می‌گیرم' })).toBeVisible();
    await expect(track.getByText(/برمی‌گردد|کم می‌شود/).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const box = await track.getByRole('button', { name: 'منتظر می‌مانم' }).boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(48);
    await track.getByRole('button', { name: 'منتظر می‌مانم' }).click();
    await expect(card).toHaveCount(0);
  });
}

test('offline: the full-page offline error shows (rule 11); after reconnecting the card is back', async ({
  page,
  context,
}) => {
  test.setTimeout(90_000);
  const track = await placeOrder(page, 'light');
  await expect(track.getByRole('heading', { name: 'پیکی پیدا نشد' })).toBeVisible({ timeout: 40_000 });
  await context.setOffline(true);
  await expect(page.getByRole('heading', { name: 'اینترنت متصل نیست' })).toBeVisible({ timeout: 20_000 });
  await context.setOffline(false);
  await expect(page.getByRole('heading', { name: 'پیکی پیدا نشد' })).toBeVisible({ timeout: 20_000 });
});
