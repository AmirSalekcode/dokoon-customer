import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { BRAND } from '../src/brand/index';

// KAN-153 (S6.3): cart → checkout → address → cash → the order's page; one order per double click.
const axeSource = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

async function readyCheckout(page: Page) {
  await page.goto('/r/naghsh?food=n1');
  const sheet = page.getByRole('dialog');
  for (const group of await sheet.getByRole('radiogroup').all()) {
    await group.getByRole('radio').first().click();
  }
  await sheet.getByRole('button', { name: /افزودن به سبد/ }).click();
  await expect(sheet).toBeHidden();
  await page.goto('/cart');
  await page.getByRole('button', { name: /ادامه و تکمیل سفارش/ }).click();
  await page.getByLabel('شماره‌ی موبایل').fill('09131234567');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await page.getByLabel('کد تأیید').fill('1234');
  await expect(page).toHaveURL(/\/checkout$/);
  await page.getByRole('button', { name: 'افزودن آدرس' }).click();
  await page.getByLabel('آدرس کامل').fill('خیابان امام، کوچه‌ی ۱۲');
  await page.getByLabel('نام گیرنده').fill('امیر');
  await page.getByLabel('موبایل گیرنده').fill('09131234567');
  await page.getByRole('button', { name: 'ذخیره‌ی آدرس' }).click();
  // Saving returns to checkout with the new address chosen.
  await expect(page).toHaveURL(/\/checkout$/);
  await expect(page.getByText('خیابان امام، کوچه‌ی ۱۲')).toBeVisible();
  await expect(page.getByText(/ارسال حدود/)).toBeVisible();
}

test('cart → checkout → cash places one order and opens its page', async ({ page }) => {
  await readyCheckout(page);
  let orders = 0;
  page.on('request', (r) => {
    if (r.method() === 'POST' && /\/v1\/orders$/.test(r.url())) orders++;
  });
  await page.getByRole('radio', { name: /پرداخت نقدی به پیک/ }).click();
  await page.getByRole('button', { name: /^ثبت سفارش(?! و پرداخت)/ }).dblclick();
  await expect(page).toHaveURL(/\/orders\/[^/]+\/paid$/);
  expect(orders).toBeLessThanOrEqual(1);
  await page.goto('/cart');
  await expect(page.getByText('سبد خرید شما خالی است')).toBeVisible();
});

for (const width of [390, 1280]) {
  test(`checkout has no horizontal scroll or axe violation at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await readyCheckout(page);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await page.evaluate(axeSource);
    const violations = await page.evaluate(async () => {
      type Axe = {
        run: (
          el: Document,
          o: object,
        ) => Promise<{ violations: { id: string; nodes: { html: string }[] }[] }>;
      };
      // Known limit of the shared SelectCard (docs/site-components.md): the chosen address card's button is
      // named by its title only, while it also shows the address line.
      const rules = { 'label-content-name-mismatch': { enabled: false } };
      const result = await (window as unknown as { axe: Axe }).axe.run(document, { rules });
      return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`);
    });
    expect(violations).toEqual([]);
  });
}

// KAN-263 (D-207, work order §1.4): pickup — no customer address, the restaurant's address, no fee row.
test('pickup: the restaurant address replaces the customer address and cash is paid at the restaurant', async ({
  page,
}) => {
  await readyCheckout(page);
  const method = page.getByRole('radiogroup', { name: 'روش تحویل' });
  await expect(method.getByRole('radio', { name: new RegExp(`ارسال با پیک ${BRAND.name}`) })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await method.getByRole('radio', { name: /مراجعهٔ حضوری/ }).click();
  await expect(page.getByRole('region', { name: 'آدرس رستوران' })).toContainText('نبش کوچه‌ی ۴');
  await expect(page.getByRole('region', { name: 'آدرس تحویل' })).toHaveCount(0);
  await expect(page.getByText(/آماده‌ی تحویل حدود/)).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'خلاصه‌ی سفارش' })).not.toContainText('هزینه‌ی ارسال');
  const name = page.getByLabel('نام و نام خانوادگی گیرنده');
  if (await name.isVisible()) {
    await name.fill('سارا');
    await page.getByLabel('شماره‌ی تماس').fill('09121234567');
  }
  await page.getByRole('radio', { name: /پرداخت نقدی در رستوران/ }).click();
  await page.getByRole('button', { name: /^ثبت سفارش(?! و پرداخت)/ }).click();
  await expect(page).toHaveURL(/\/orders\/[^/]+\/paid$/);
  // KAN-264: the result names the method and pickup cash is paid at the restaurant.
  await expect(page.getByText('روش تحویل: مراجعهٔ حضوری')).toBeVisible();
  await expect(page.getByText(/مبلغ قابل پرداخت در رستوران/)).toBeVisible();
  await page.getByRole('button', { name: 'پیگیری سفارش' }).click();
  const place = page.getByRole('region', { name: 'محل تحویل' });
  await expect(place).toContainText('نبش کوچه‌ی ۴');
  await expect(place.getByRole('button', { name: 'مسیریابی با نشان' })).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'تماس' }).getByRole('link', { name: /تماس با رستوران/ }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: /تماس با پیک/ })).toHaveCount(0);
});
