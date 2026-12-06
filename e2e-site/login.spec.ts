import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// KAN-143 (S4.1): phone + code on the website, against the mock cookie session.
const axeSource = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

async function violations(page: Page) {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.evaluate(axeSource);
  return page.evaluate(async () => {
    type Axe = { run: (el: Document) => Promise<{ violations: { id: string; nodes: unknown[] }[] }> };
    const result = await (window as unknown as { axe: Axe }).axe.run(document);
    return result.violations.map(
      (v) => v.id + ': ' + v.nodes.map((n) => (n as { html: string }).html.slice(0, 160)).join(' | '),
    );
  });
}

async function sendCode(page: Page, phone: string) {
  await page.getByLabel('شماره‌ی موبایل').fill(phone);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await expect(page.getByRole('heading', { name: 'کد تأیید' })).toBeVisible();
}

test('a customer signs in with Persian digits and is greeted on the home page', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('banner').getByRole('link', { name: 'ورود / ثبت‌نام' }).click();
  expect(await violations(page)).toEqual([]);
  await sendCode(page, '۰۹۱۳۱۲۳۴۵۶۷');
  expect(await violations(page)).toEqual([]);

  await page.getByLabel('کد تأیید').fill('0000');
  await expect(page.getByRole('alert')).toHaveText('کد واردشده درست نیست.');
  await page.getByLabel('کد تأیید').fill('۱۲۳۴');

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('banner').getByRole('link', { name: 'امیر', exact: true })).toBeVisible();
  const keys = await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]);
  expect(keys.filter((k) => /session|token|auth|phone/i.test(k))).toEqual([]);

  // «back» does not return to the code or phone pages.
  await page.goBack();
  expect(page.url()).not.toContain('/login');
});

test('a protected page asks for the login and comes back after it', async ({ page }) => {
  await page.goto('/orders');
  await expect(page).toHaveURL(/\/login\?after=%2Forders$/);
  await sendCode(page, '09131234567');
  await page.getByLabel('کد تأیید').fill('1234');
  await expect(page).toHaveURL(/\/orders$/);
  await expect(page.locator('[data-route="orders"]')).toBeVisible();
});

test('the sample owner account of the mock build opens the panel', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('radio', { name: 'رستوران‌دار هستم' }).check();
  await page.getByRole('button', { name: 'پر کردن شماره' }).click();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await page.getByLabel('کد تأیید').fill('1234');
  await expect(page).toHaveURL(/\/panel$/);
  await expect(page.locator('[data-route="panel"]')).toBeVisible();
});
