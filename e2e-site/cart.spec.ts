import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// KAN-151 (S6.1): the cart page — guest → «ادامه» → login → back to checkout; remove at zero asks first.
const axeSource = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

async function addFood(page: Page) {
  await page.goto('/r/naghsh?food=n1');
  const sheet = page.getByRole('dialog');
  for (const group of await sheet.getByRole('radiogroup').all()) {
    await group.getByRole('radio').first().click();
  }
  await sheet.getByRole('button', { name: /افزودن به سبد/ }).click();
  await expect(sheet).toBeHidden();
}

test('an empty cart offers the restaurants', async ({ page }) => {
  await page.goto('/cart');
  await expect(page.getByText('سبد خرید شما خالی است')).toBeVisible();
  await page.getByRole('button', { name: 'دیدن رستوران‌ها' }).click();
  await expect(page).toHaveURL(/\/restaurants$/);
});

test('a guest continues to the login and lands on checkout after it', async ({ page }) => {
  await addFood(page);
  await page.getByRole('link', { name: /سبد خرید، ۱ مورد/ }).click();
  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.getByRole('button', { name: /ادامه و تکمیل سفارش/ })).toContainText('تومان');
  await page.getByRole('button', { name: /ادامه و تکمیل سفارش/ }).click();
  await expect(page).toHaveURL(/\/login\?after=%2Fcheckout$/);
  await page.getByLabel('شماره‌ی موبایل').fill('09131234567');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await page.getByLabel('کد تأیید').fill('1234');
  await expect(page).toHaveURL(/\/checkout$/);
});

test('decreasing the last item asks before removing it', async ({ page }) => {
  await addFood(page);
  await page.goto('/cart');
  await page.getByRole('button', { name: /کم کردن یک عدد/ }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toBeVisible();
  // Browser back closes the confirmation, the line stays.
  await page.goBack();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('list', { name: 'غذاهای سبد' }).getByRole('listitem')).toHaveCount(1);
  await page.getByRole('button', { name: /کم کردن یک عدد/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'حذف' }).click();
  await expect(page.getByText('سبد خرید شما خالی است')).toBeVisible();
});

for (const width of [390, 1280]) {
  test(`cart has no horizontal scroll or axe violation at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await addFood(page);
    await page.goto('/cart');
    await expect(page.getByRole('list', { name: 'غذاهای سبد' })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await page.evaluate(axeSource);
    const violations = await page.evaluate(async () => {
      type Axe = {
        run: (el: Document) => Promise<{ violations: { id: string; nodes: { html: string }[] }[] }>;
      };
      const result = await (window as unknown as { axe: Axe }).axe.run(document);
      return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`);
    });
    expect(violations).toEqual([]);
  });
}

// KAN-186 (audit §4 #5): from 1200px the restaurant page has the design's «سبد خرید» column.
test('the desktop restaurant page shows the cart column', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1200, 'the column is a desktop layout');
  await page.goto('/r/naghsh');
  const col = page.getByRole('complementary', { name: 'سبد خرید' });
  await expect(col.getByText('سبد خرید شما خالی است')).toBeVisible();
  await addFood(page);
  await expect(col.getByRole('list', { name: 'غذاهای سبد' }).getByRole('listitem')).toHaveCount(1);
  await col.getByRole('button', { name: /ادامه و تکمیل سفارش/ }).click();
  await expect(page).toHaveURL(/\/cart$/);
});
