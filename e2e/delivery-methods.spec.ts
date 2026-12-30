import { expect, test, type Page } from '@playwright/test';
import { BRAND } from '../src/brand/index';

// KAN-271: the third delivery method end to end on the customer app. LOGHMECHI (cash) and PICKUP (cash) are
// walked in checkout.spec.ts; here the restaurant's OWN courier (burger) pays online through the gateway.
// Together with the panel/courier specs this covers every method; no commission or phone is shown to the customer.
const visible = (page: Page) => page.locator('main:not([hidden])');
const screen = (page: Page, id: string) => page.locator(`main[data-screen="${id}"]:not([hidden])`);

test('own courier: checkout names the courier, online payment, tracking shows only the restaurant to call', async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem(
      'dk-consent',
      JSON.stringify({ version: 1, analytics: false, decidedAt: '2026-11-18' }),
    );
    localStorage.setItem('dk-launch', JSON.stringify({ seenOnboarding: true, cityId: 'shahreza' }));
    localStorage.setItem(
      'dk-cart',
      JSON.stringify({
        restaurant: { id: 'burger', name: 'برگر لاین' },
        lines: [
          { lineId: 'b1', foodId: 'b1', title: 'چیزبرگر دوبل', unitPrice: 260000, qty: 1, options: [] },
        ],
        note: '',
        promoCode: '',
      }),
    );
    localStorage.setItem(
      'dk-session',
      JSON.stringify({ accessToken: 'mock-access', refreshToken: 'mock-refresh', user: null }),
    );
  });
  await page.goto('/');
  await expect(visible(page).getByRole('heading', { name: 'نزدیک شما' })).toBeVisible();
  await page.getByRole('navigation', { name: 'منوی اصلی' }).getByRole('button', { name: /سبد/ }).click();
  await screen(page, 'cart')
    .getByRole('button', { name: /ادامه و تکمیل سفارش/ })
    .click();

  const co = screen(page, 'checkout');
  const method = co.getByRole('radiogroup', { name: 'روش تحویل' });
  // Which courier it is comes with the first price, once there is an address (D-275).
  await expect(method.getByRole('radio', { name: /ارسال با پیک/ })).toBeVisible();

  await co.getByRole('button', { name: 'افزودن آدرس' }).click();
  const add = screen(page, 'addaddr');
  await add.getByLabel('آدرس کامل').fill('خیابان امام، کوچه‌ی ۱۲');
  await add.getByLabel('نام گیرنده').fill('امیر');
  await add.getByLabel('موبایل گیرنده').fill('09131234567');
  await add.getByRole('button', { name: 'ذخیره‌ی آدرس' }).click();

  await expect(method.getByRole('radio', { name: /ارسال با پیک رستوران/ })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(method.getByRole('radio', { name: /مراجعهٔ حضوری/ })).toBeVisible();
  await expect(method.getByRole('radio', { name: new RegExp(`ارسال با پیک ${BRAND.name}`) })).toHaveCount(0);
  // This restaurant takes no cash: no cash option, online only.
  await expect(co.getByRole('radio', { name: /پرداخت نقدی/ })).toHaveCount(0);
  await co.getByRole('button', { name: /^ثبت سفارش و پرداخت/ }).click();
  const gw = screen(page, 'gateway');
  await expect(gw).toContainText('درگاه آزمایشی');
  await gw.getByRole('button', { name: 'پرداخت موفق' }).click();

  const paid = screen(page, 'paid');
  await expect(paid).toContainText('پرداخت موفق');
  await expect(paid).toContainText('روش تحویل: ارسال با پیک رستوران');
  await paid.getByRole('button', { name: 'پیگیری سفارش' }).click();

  const track = screen(page, 'track');
  await expect(track.getByRole('status')).toBeVisible();
  await expect(track.getByRole('link', { name: 'تماس با رستوران' })).toBeVisible();
  // Own courier: the customer never gets Dokoon courier info, and no commission appears anywhere.
  await expect(track.getByRole('link', { name: /تماس با پیک/ })).toHaveCount(0);
  await expect(track).not.toContainText('کمیسیون');
});
