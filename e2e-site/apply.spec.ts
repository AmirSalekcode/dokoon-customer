import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

// KAN-142 (S3.5): the courier fills the form to the success message; the CSP is not violated by validation.
const axeSource = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('a courier application from the home page to the success message', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'ثبت‌نام پیک' }).click();
  await expect(page).toHaveURL(/\/apply\?kind=courier$/);
  await page.evaluate(() => {
    document.addEventListener('securitypolicyviolation', () => {
      document.documentElement.dataset.csp = 'violated';
    });
  });
  const submit = page.getByRole('button', { name: 'ثبت درخواست' });
  await expect(submit).toBeDisabled();
  await page.getByLabel('نام و نام خانوادگی').fill('رضا کریمی');
  await page.getByLabel('نوع وسیله‌ی نقلیه').selectOption('موتورسیکلت');
  await page.getByLabel('محدوده‌ی فعالیت').fill('مرکز شهر');
  await page.getByLabel('شماره‌ی تماس').fill('۰۹۱۲۱۲۳۴۵۶۷');

  await page.evaluate(axeSource);
  const violations = await page.evaluate(async () => {
    type Axe = { run: (el: Document) => Promise<{ violations: { id: string }[] }> };
    const result = await (window as unknown as { axe: Axe }).axe.run(document);
    return result.violations.map((v) => v.id);
  });
  expect(violations).toEqual([]);

  await submit.click();
  await expect(page.getByRole('heading', { name: 'درخواست شما ثبت شد' })).toBeFocused();
  await expect(page.locator('html')).not.toHaveAttribute('data-csp', 'violated');
  await page.getByRole('button', { name: 'بازگشت' }).last().click();
  await expect(page).toHaveURL(/\/$/);
});
