import { expect, test, type Page } from '@playwright/test';

// KAN-161 (S8.3): the panel's orders on the site — tabs, the new-order alert, accept with a prep time, reject.
type Mocks = { stream: { emit: (m: unknown) => void }; addOrder: () => unknown };

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

async function openOrders(page: Page) {
  await page.goto('/login?after=%2Fpanel');
  await page.getByRole('radio', { name: 'رستوران‌دار هستم' }).check();
  await page.getByLabel('شماره‌ی موبایل').fill('09130000001');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await page.getByLabel('کد تأیید').fill('1234');
  await page.getByRole('button', { name: 'شروع شیفت و فعال‌سازی صدا' }).click();
  await expect(page).toHaveURL(/\/panel$/);
  await expect(page.getByRole('tab', { name: /^جدید/ })).toBeVisible();
  // The live stream is connected once the header says so.
  await expect(page.getByRole('status').filter({ hasText: 'متصل' })).toBeVisible();
}

async function newOrder(page: Page) {
  await page.evaluate(() => {
    const m = (window as unknown as { __dkSiteMocks: Mocks }).__dkSiteMocks;
    m.stream.emit({ event: 'order.created', data: m.addOrder() });
  });
}

test('a live order rings the alert, and accepting it with 20 minutes moves it to «در حال آماده‌سازی»', async ({
  page,
}) => {
  await openOrders(page);
  const before = await page.getByRole('tab', { name: /^در حال آماده‌سازی/ }).textContent();
  await newOrder(page);
  const alert = page.getByRole('alertdialog');
  await expect(alert.getByRole('heading', { name: 'سفارش جدید!' })).toBeVisible();
  await expect(alert.getByRole('timer')).toHaveAccessibleName(/[۰-۹]:[۰-۹]{2}/);
  await alert.getByRole('button', { name: 'پذیرش سفارش' }).click();
  const sheet = page.getByRole('dialog', { name: 'زمان آماده‌سازی' });
  await sheet.getByRole('button', { name: /^۲۰/ }).click();
  await sheet.getByRole('button', { name: 'تأیید و پذیرش سفارش' }).click();
  await expect(page.getByText('سفارش پذیرفته شد')).toBeVisible();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByRole('tab', { name: /^در حال آماده‌سازی/ })).not.toHaveText(before ?? '');
});

test('rejecting needs a reason and the order leaves «جدید»', async ({ page }) => {
  await openOrders(page);
  await newOrder(page);
  await page.getByRole('alertdialog').getByRole('button', { name: 'رد سفارش' }).click();
  await page
    .getByRole('radiogroup', { name: 'دلیل رد سفارش' })
    .getByRole('radio', { name: 'مواد اولیه تمام شده' })
    .click();
  await page.getByRole('dialog').getByRole('button', { name: 'رد سفارش' }).click();
  await expect(page.getByText('سفارش رد شد')).toBeVisible();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
});

test('the customer phone is never shown in full', async ({ page }) => {
  await openOrders(page);
  await page.getByRole('tab', { name: /^جدید/ }).click();
  const card = page.locator('[data-screen="orders"]').getByRole('button').first();
  await card.click();
  const text = await page.locator('main').innerText();
  expect(text).not.toMatch(/[۰0]۹[۰-۹]{9}|09\d{9}/);
});

test('answered on another device: the alert closes by itself (D-96)', async ({ page }) => {
  await openOrders(page);
  await page.evaluate(() => {
    const m = (window as unknown as { __dkSiteMocks: Mocks }).__dkSiteMocks;
    const o = m.addOrder() as { id: string };
    m.stream.emit({ event: 'order.created', data: o });
    (window as unknown as { __dkOrder: unknown }).__dkOrder = JSON.parse(JSON.stringify(o));
  });
  await expect(page.getByRole('alertdialog')).toBeVisible();
  // The other device accepts on the server, then the stream tells this one.
  await page.evaluate(async () => {
    const w = window as unknown as { __dkSiteMocks: Mocks; __dkOrder: { id: string } };
    const csrf = /(?:^|; )dk_csrf=([^;]*)/.exec(document.cookie)?.[1] ?? '';
    const res = await fetch(`/v1/r/orders/${w.__dkOrder.id}/accept`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body: JSON.stringify({ prepMinutes: 30 }),
    });
    if (!res.ok) throw new Error(`accept failed ${res.status}`);
    w.__dkSiteMocks.stream.emit({ event: 'order.updated', data: await res.json() });
  });
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
});
