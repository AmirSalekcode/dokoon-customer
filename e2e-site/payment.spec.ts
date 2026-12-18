import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// KAN-154 (S6.4): online payment — gateway (mock simulator), payfail, retry, paid; the URL is never trusted.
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

async function axe(page: Page) {
  await page.evaluate(axeSource);
  return page.evaluate(async () => {
    type Axe = {
      run: (el: Document) => Promise<{ violations: { id: string; nodes: { html: string }[] }[] }>;
    };
    const result = await (window as unknown as { axe: Axe }).axe.run(document);
    return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`);
  });
}

test('failed payment → payfail keeps the cart → retry → paid', async ({ page }) => {
  await readyCheckout(page);
  await page.getByRole('button', { name: /^ثبت سفارش و پرداخت/ }).click();
  await expect(page).toHaveURL(/\/pay\/gateway\?order=/);
  await page.getByRole('button', { name: 'پرداخت ناموفق' }).click();
  await expect(page).toHaveURL(/\/orders\/[^/]+\/payfail$/);
  await expect(page.getByRole('heading', { name: 'پرداخت ناموفق بود' })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  const orderUrl = page.url().replace(/\/payfail$/, '');

  // A forged «paid» link is not believed: the server says the order is not paid.
  await page.goto(`${orderUrl}/paid?status=ok`);
  await expect(page).toHaveURL(/\/payfail$/);
  await expect(page.getByText('پرداخت موفق', { exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: 'تلاش دوباره' }).click();
  await expect(page).toHaveURL(/\/pay\/gateway\?order=/);
  await page.getByRole('button', { name: 'پرداخت موفق' }).click();
  await expect(page).toHaveURL(/\/orders\/[^/]+\/paid$/);
  await expect(page.getByText('پرداخت موفق', { exact: true })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await expect(page.getByRole('banner').getByRole('link', { name: /سبد خرید، ۱ مورد/ })).toHaveCount(0);
});

test('payfail offers cash and returns to checkout with cash chosen', async ({ page }) => {
  await readyCheckout(page);
  await page.getByRole('button', { name: /^ثبت سفارش و پرداخت/ }).click();
  await page.getByRole('button', { name: 'پرداخت ناموفق' }).click();
  await page.getByRole('button', { name: 'انتخاب پرداخت نقدی' }).click();
  await expect(page).toHaveURL(/\/checkout\?pay=cash$/);
  await expect(page.getByRole('radio', { name: /پرداخت نقدی به پیک/ })).toHaveAttribute(
    'aria-checked',
    'true',
  );
});
