import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// KAN-144 (S4.2): role choice, new-customer profile, «role mismatch» and «no restaurant».
const axeSource = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

async function violations(page: Page) {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.evaluate(axeSource);
  return page.evaluate(async () => {
    type Axe = { run: (el: Document) => Promise<{ violations: { id: string }[] }> };
    const result = await (window as unknown as { axe: Axe }).axe.run(document);
    return result.violations.map((v) => v.id);
  });
}

async function signIn(page: Page, phone: string, code = '1234') {
  await page.getByLabel('شماره‌ی موبایل').fill(phone);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await page.getByLabel('کد تأیید').fill(code);
}

test('a new customer completes the profile and is greeted', async ({ page }) => {
  await page.goto('/login');
  await signIn(page, '09121234567');
  await expect(page).toHaveURL(/\/setup$/);
  await expect(page.getByRole('heading', { name: 'تکمیل پروفایل' })).toBeVisible();
  expect(await violations(page)).toEqual([]);
  await page.getByLabel('نام و نام خانوادگی').fill('رضا کریمی');
  await page.getByRole('button', { name: 'ادامه' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('banner').getByRole('button', { name: /سلام رضا کریمی عزیز/ })).toBeVisible();
  await page.goBack();
  expect(page.url()).not.toContain('/setup');
});

test('a number that owns a restaurant, signed in as a customer, may go on to the panel', async ({ page }) => {
  await page.goto('/login');
  await signIn(page, '09130000001');
  await expect(page).toHaveURL(/\/setup\/role-mismatch$/);
  expect(await violations(page)).toEqual([]);
  await page.getByRole('button', { name: 'ورود به پنل رستوران' }).click();
  await expect(page).toHaveURL(/\/login\?after=%2Fpanel$/);
  await expect(page.getByRole('radio', { name: 'رستوران‌دار هستم' })).toBeChecked();
  await signIn(page, '09130000001');
  await expect(page).toHaveURL(/\/panel$/);
});

test('a customer opening the panel is told it is closed to them', async ({ page }) => {
  await page.goto('/login');
  await signIn(page, '09131234567');
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/panel');
  await expect(page).toHaveURL(/\/setup\/role-mismatch$/);
  await page.getByRole('button', { name: 'ادامه به‌عنوان مشتری' }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('the role is changed from the account menu, without signing out', async ({ page }) => {
  await page.goto('/login');
  await signIn(page, '09131234567');
  await expect(page).toHaveURL(/\/$/);
  await page
    .getByRole('banner')
    .getByRole('button', { name: /منوی حساب/ })
    .click();
  await page.getByRole('link', { name: 'تغییر نقش' }).click();
  await expect(page).toHaveURL(/\/setup$/);
  await expect(page.getByRole('radio', { name: /مشتری/ })).toBeChecked();
  await page.getByRole('button', { name: 'ادامه' }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('an owner number without a restaurant gets the «no restaurant» page', async ({ page }) => {
  await page.goto('/login?after=%2Fpanel');
  await signIn(page, '09121234567');
  await expect(page).toHaveURL(/\/setup\/no-owner$/);
  expect(await violations(page)).toEqual([]);
  await page.getByRole('button', { name: 'ثبت رستوران' }).click();
  await expect(page).toHaveURL(/\/apply\?kind=restaurant$/);
});
