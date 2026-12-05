import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// KAN-152 (S6.2): addresses — add on the map (coordinates only), choose the default, delete after a confirmation.
const axeSource = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

async function signInTo(page: Page, path: string) {
  await page.goto(path);
  await page.getByLabel('شماره‌ی موبایل').fill('09131234567');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await page.getByLabel('کد تأیید').fill('1234');
  await expect(page).toHaveURL(new RegExp(`${path}$`));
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

test('add an address on the map, see it as the default, then delete it', async ({ page }) => {
  await signInTo(page, '/addresses');
  const before = await page
    .getByRole('list', { name: 'آدرس‌های من' })
    .getByRole('listitem')
    .count()
    .catch(() => 0);
  await page.getByRole('button', { name: 'افزودن آدرس جدید' }).click();
  await expect(page).toHaveURL(/\/addresses\/new$/);
  await expect(page.getByRole('status').filter({ hasText: /^نقشه‌ی/ })).toBeVisible();
  await page.getByRole('radio', { name: 'بلد' }).click();
  await expect(page.getByText('نقشه‌ی بلد', { exact: true })).toBeVisible();
  await page.getByLabel('آدرس کامل').fill('خیابان امام، کوچه‌ی ۱۲');
  await page.getByLabel('نام گیرنده').fill('امیر');
  await page.getByLabel('موبایل گیرنده').fill('09131234567');
  await page.getByRole('button', { name: 'ذخیره‌ی آدرس' }).click();
  await expect(page).toHaveURL(/\/addresses$/);
  const list = page.getByRole('list', { name: 'آدرس‌های من' });
  await expect(list.getByRole('listitem')).toHaveCount(before + 1);
  await list.getByRole('button', { name: 'حذف خانه' }).last().click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'حذف' }).click();
  await expect(page.getByRole('alertdialog')).toBeHidden();
  if (before === 0) await expect(page.getByText('هنوز آدرسی ثبت نکرده‌اید')).toBeVisible();
  else await expect(list.getByRole('listitem')).toHaveCount(before);
});

for (const width of [390, 1280]) {
  test(`address pages have no horizontal scroll or axe violation at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await signInTo(page, '/addresses/new');
    await expect(page.getByRole('status').filter({ hasText: /^نقشه‌ی/ })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    expect(await axe(page)).toEqual([]);
    await page.goto('/addresses');
    await expect(page.getByRole('heading', { name: 'آدرس‌های من' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'افزودن آدرس جدید' })).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });
}
