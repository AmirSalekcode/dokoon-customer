import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// KAN-155 (S7.1): cash order → track → cancel; report page; no horizontal scroll, no axe violation.
const axeSource = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

/** Places a cash order through the real flow and returns the URL of its track page. */
async function placeCashOrder(page: Page) {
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
  await expect(page).toHaveURL(/\/checkout$/);
  await expect(page.getByText(/ارسال حدود/)).toBeVisible();
  await page.getByRole('radio', { name: /پرداخت نقدی به پیک/ }).click();
  await page.getByRole('button', { name: /^ثبت سفارش(?! و پرداخت)/ }).click();
  await expect(page).toHaveURL(/\/orders\/[^/]+\/paid$/);
  await page.getByRole('button', { name: 'پیگیری سفارش' }).click();
  await expect(page).toHaveURL(/\/orders\/[^/]+$/);
  return page.url();
}

async function axe(page: Page) {
  await page.evaluate(axeSource);
  return page.evaluate(async () => {
    type Axe = {
      run: (el: Document, o: object) => Promise<{ violations: { id: string; nodes: { html: string }[] }[] }>;
    };
    // Known limit of the shared SelectCard (docs/site-components.md).
    const rules = { 'label-content-name-mismatch': { enabled: false } };
    const result = await (window as unknown as { axe: Axe }).axe.run(document, { rules });
    return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`);
  });
}

const noOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('cash order → track → cancel; back returns to the order', async ({ page }) => {
  const trackUrl = await placeCashOrder(page);
  await expect(page.locator('[data-route="track"]').getByRole('status')).toHaveText('سفارش ثبت شد');
  await expect(page.getByRole('list', { name: 'مراحل سفارش' })).toBeVisible();
  expect(await noOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axe(page)).toEqual([]);

  await page.getByRole('button', { name: 'لغو سفارش' }).click();
  await expect(page).toHaveURL(`${trackUrl}/cancel`);
  await expect(page.getByRole('button', { name: 'تأیید لغو سفارش' })).toBeDisabled();
  await page.getByRole('radio', { name: 'اشتباه سفارش دادم' }).click();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'تأیید لغو سفارش' }).click();
  await expect(page).toHaveURL(trackUrl);
  await expect(page.locator('[data-route="track"]').getByRole('status')).toHaveText('سفارش لغو شد');
  await expect(page.getByRole('button', { name: 'لغو سفارش' })).toHaveCount(0);

  // A second cancel of the same order is refused by the server, and its message is shown.
  await page.goto(`${trackUrl}/cancel`);
  await page.getByRole('radio', { name: 'اشتباه سفارش دادم' }).click();
  await page.getByRole('button', { name: 'تأیید لغو سفارش' }).click();
  await expect(page.getByRole('alert')).toHaveText(/قابل لغو نیست/);
});

test('report a problem with a photo', async ({ page }) => {
  const trackUrl = await placeCashOrder(page);
  await page.getByRole('button', { name: 'گزارش مشکل سفارش' }).click();
  await expect(page).toHaveURL(`${trackUrl}/report`);
  await page.getByRole('radio', { name: 'تأخیر در تحویل' }).click();
  await page.getByLabel('توضیح مشکل').fill('خیلی دیر رسید');
  const input = page.locator('input[type=file]');
  await input.setInputFiles({ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('x') });
  await expect(page.getByRole('alert')).toHaveText('فقط عکس jpeg، png یا webp قابل ارسال است.');
  // 1×1 transparent PNG.
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
    'base64',
  );
  await input.setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: png });
  await expect(page.getByRole('button', { name: 'حذف عکس ۱' })).toBeVisible();
  expect(await noOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'ثبت گزارش' }).click();
  await expect(page.getByRole('heading', { name: 'گزارش شما ثبت شد' })).toBeVisible();
  await page.getByRole('button', { name: 'بازگشت به سفارش' }).click();
  await expect(page).toHaveURL(trackUrl);
});
