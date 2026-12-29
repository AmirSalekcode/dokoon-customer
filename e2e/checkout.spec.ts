import { expect, test, type Page } from '@playwright/test';

const visible = (page: Page) => page.locator('main:not([hidden])');
const screen = (page: Page, id: string) => page.locator(`main[data-screen="${id}"]:not([hidden])`);

async function seed(page: Page, { loggedIn }: { loggedIn: boolean }) {
  await page.addInitScript(
    ({ loggedIn }) => {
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
          restaurant: { id: 'naghsh', name: 'کباب‌سرای نقش‌جهان' },
          lines: [{ lineId: 'n2', foodId: 'n2', title: 'کباب برگ', unitPrice: 420000, qty: 1, options: [] }],
          note: '',
          promoCode: '',
        }),
      );
      if (loggedIn)
        localStorage.setItem(
          'dk-session',
          JSON.stringify({ accessToken: 'mock-access', refreshToken: 'mock-refresh', user: null }),
        );
    },
    { loggedIn },
  );
  await page.goto('/');
  await expect(visible(page).getByRole('heading', { name: 'نزدیک شما' })).toBeVisible();
  await page.getByRole('navigation', { name: 'منوی اصلی' }).getByRole('button', { name: /سبد/ }).click();
  await expect(screen(page, 'cart').getByRole('heading', { name: 'کباب‌سرای نقش‌جهان' })).toBeVisible();
}

test('cart: server totals, promo code, guest is sent to login at checkout', async ({ page }) => {
  await seed(page, { loggedIn: false });
  const cart = screen(page, 'cart');
  const sum = cart.getByRole('region', { name: 'خلاصه‌ی پرداخت' });
  await expect(sum).toContainText('۴۶۵٬۰۰۰');
  await cart.getByLabel('کد تخفیف').fill('LOGHME10');
  await cart.getByRole('button', { name: 'اعمال' }).click();
  await expect(cart.getByText('کد تخفیف اعمال شد')).toBeVisible();
  await expect(sum).toContainText('۴۲۳٬۰۰۰');
  await cart.getByRole('button', { name: /ادامه و تکمیل سفارش/ }).click();
  await expect(screen(page, 'login')).toBeVisible();
});

test('checkout: add an address, pay cash → paid; back goes home', async ({ page }) => {
  await seed(page, { loggedIn: true });
  await screen(page, 'cart')
    .getByRole('button', { name: /ادامه و تکمیل سفارش/ })
    .click();
  const co = screen(page, 'checkout');
  // The server gives no price, courier or time before there is an address (D-275); the page says so.
  await expect(co.getByText('هزینه‌ی ارسال و مبلغ نهایی بعد از انتخاب آدرس محاسبه می‌شود.')).toBeVisible();
  await expect(co.getByRole('button', { name: /^ثبت سفارش/ })).toBeDisabled();
  await co.getByRole('button', { name: 'افزودن آدرس' }).click();

  const add = screen(page, 'addaddr');
  await expect(add.getByRole('radiogroup', { name: 'سرویس نقشه' })).toBeVisible();
  await add.getByLabel('آدرس کامل').fill('خیابان امام، کوچه‌ی ۱۲');
  await add.getByLabel('نام گیرنده').fill('امیر');
  await add.getByLabel('موبایل گیرنده').fill('09131234567');
  await add.getByRole('button', { name: 'ذخیره‌ی آدرس' }).click();

  await expect(co.getByRole('region', { name: 'آدرس تحویل' })).toContainText('خیابان امام، کوچه‌ی ۱۲');
  await expect(co.getByRole('region', { name: 'زمان تحویل' })).toContainText(
    'ارسال حدود ۲۵ تا ۳۵ دقیقه‌ی دیگر',
  );
  await co.getByRole('radio', { name: /پرداخت نقدی به پیک/ }).click();
  await co.getByRole('button', { name: /^ثبت سفارش/ }).click();

  const paid = screen(page, 'paid');
  await expect(paid.getByRole('heading', { name: 'سفارش شما ثبت شد' })).toBeVisible();
  await expect(paid).toContainText('مبلغ قابل پرداخت هنگام تحویل: ۴۶۵٬۰۰۰ تومان');
  await page.goBack();
  await expect(visible(page).getByRole('heading', { name: 'نزدیک شما' })).toBeVisible();
  // cart was emptied
  await page.getByRole('navigation', { name: 'منوی اصلی' }).getByRole('button', { name: /سبد/ }).click();
  await expect(screen(page, 'cart').getByRole('heading', { name: 'سبد خرید شما خالی است' })).toBeVisible();
});

test('checkout layout fits 390 wide without horizontal scroll', async ({ page }) => {
  await seed(page, { loggedIn: true });
  await screen(page, 'cart')
    .getByRole('button', { name: /ادامه و تکمیل سفارش/ })
    .click();
  await expect(screen(page, 'checkout').getByRole('region', { name: 'روش پرداخت' })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

// KAN-263 (D-207, work order §1.4): «روش تحویل» — pickup needs no address; switching keeps the cart.
test('checkout: pickup hides the address, shows the restaurant and pays cash at the restaurant', async ({
  page,
}) => {
  await seed(page, { loggedIn: true });
  await screen(page, 'cart')
    .getByRole('button', { name: /ادامه و تکمیل سفارش/ })
    .click();
  const co = screen(page, 'checkout');
  const method = co.getByRole('radiogroup', { name: 'روش تحویل' });
  await expect(method.getByRole('radio', { name: /ارسال با پیک/ })).toHaveAttribute('aria-checked', 'true');
  await method.getByRole('radio', { name: /مراجعهٔ حضوری/ }).click();
  // «برای خودم» takes the account's name and phone; the fields appear only when the account has none.
  const name = co.getByLabel('نام گیرنده');
  if (await name.isVisible()) {
    await name.fill('سارا');
    await co.getByLabel('موبایل گیرنده').fill('09121234567');
  }
  await expect(co.getByRole('region', { name: 'آدرس رستوران' })).toContainText('نبش کوچه‌ی ۴');
  await expect(co.getByRole('region', { name: 'آدرس تحویل' })).toHaveCount(0);
  await expect(co.getByRole('region', { name: 'زمان آماده شدن' })).toContainText(
    'آماده‌ی تحویل حدود ۱۵ تا ۲۰',
  );
  const sum = co.getByRole('region', { name: 'خلاصه‌ی سفارش' });
  await expect(sum).toContainText('۴۲۰٬۰۰۰');
  await expect(sum).not.toContainText('هزینه‌ی ارسال');
  await co.getByRole('radio', { name: /پرداخت نقدی در رستوران/ }).click();
  await co.getByRole('button', { name: /^ثبت سفارش/ }).click();
  const paid = screen(page, 'paid');
  await expect(paid.getByRole('heading', { name: 'سفارش شما ثبت شد' })).toBeVisible();
  // KAN-264: the result names the method and pickup cash is paid at the restaurant.
  await expect(paid).toContainText('روش تحویل: مراجعهٔ حضوری');
  await expect(paid).toContainText('مبلغ قابل پرداخت در رستوران');
  await paid.getByRole('button', { name: 'پیگیری سفارش' }).click();
  const track = screen(page, 'track');
  const place = track.getByRole('region', { name: 'محل تحویل' });
  await expect(place).toContainText('نبش کوچه‌ی ۴');
  await expect(place.getByRole('button', { name: 'مسیریابی با نشان' })).toBeVisible();
  await expect(place.getByRole('button', { name: 'مسیریابی با بلد' })).toBeVisible();
  await expect(track.getByRole('region', { name: 'جزئیات سفارش' })).not.toContainText('آدرس تحویل');
  await expect(track.getByRole('link', { name: 'تماس با رستوران' })).toBeVisible();
  await expect(track.getByRole('link', { name: /تماس با پیک/ })).toHaveCount(0);
});

test('checkout: the restaurant changes its courier after the quote → new method and amount, confirm again', async ({
  page,
}) => {
  await seed(page, { loggedIn: true });
  await screen(page, 'cart')
    .getByRole('button', { name: /ادامه و تکمیل سفارش/ })
    .click();
  const co = screen(page, 'checkout');
  await co.getByRole('button', { name: 'افزودن آدرس' }).click();
  const add = screen(page, 'addaddr');
  await add.getByLabel('آدرس کامل').fill('خیابان امام، کوچه‌ی ۱۲');
  await add.getByLabel('نام گیرنده').fill('امیر');
  await add.getByLabel('موبایل گیرنده').fill('09131234567');
  await add.getByRole('button', { name: 'ذخیره‌ی آدرس' }).click();
  await expect(co.getByRole('region', { name: 'خلاصه‌ی سفارش' })).toContainText('۴۶۵٬۰۰۰');
  await page.evaluate(() =>
    localStorage.setItem(
      'dk-mock-delivery',
      JSON.stringify({ naghsh: { deliveryProvider: 'RESTAURANT', fee: 30000 } }),
    ),
  );
  await co.getByRole('button', { name: /^ثبت سفارش/ }).click();
  const notice = co.getByRole('alert');
  await expect(notice).toContainText('روش یا هزینه‌ی ارسال تغییر کرد');
  await expect(notice).toContainText('ارسال با پیک رستوران');
  await expect(notice).toContainText('۴۵۰٬۰۰۰ تومان');
  await co.getByRole('button', { name: /تأیید و ثبت سفارش/ }).click();
  await expect(screen(page, 'gateway')).toContainText('۴۵۰٬۰۰۰ تومان');
});
