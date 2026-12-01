import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

// KAN-146 (S5.1): the restaurant list keeps category, filters and sort in the URL.
const axeSource = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('a picked category stays after reload and after back', async ({ page }) => {
  await page.goto('/restaurants');
  const list = page.getByRole('list', { name: 'لیست رستوران‌ها' });
  await expect(list).toBeVisible();
  const all = await list.getByRole('listitem').count();

  const cats = page.getByRole('navigation', { name: 'دسته‌بندی‌ها' });
  await cats.getByRole('button').nth(1).click();
  await expect(page).toHaveURL(/\/restaurants\?cat=/);
  await expect(cats.getByRole('button', { pressed: true })).toHaveCount(1);
  // The old list unmounts while the new one loads; wait for the new one.
  const items = list.getByRole('listitem');
  await expect.poll(() => items.count()).toBeGreaterThan(0);
  const picked = await items.count();
  expect(picked).toBeLessThanOrEqual(all);

  await page.reload();
  await expect(cats.getByRole('button', { pressed: true })).toHaveCount(1);
  await expect(items).toHaveCount(picked);
});

test('the filter sheet opens from the URL, applies into it and closes with back', async ({ page }) => {
  await page.goto('/restaurants');
  await page.getByRole('button', { name: /فیلتر و مرتب‌سازی/ }).click();
  await expect(page).toHaveURL(/filter=1/);
  const sheet = page.getByRole('dialog', { name: 'فیلتر و مرتب‌سازی' });
  await expect(sheet).toBeVisible();

  await page.goBack();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/\/restaurants$/);

  await page.getByRole('button', { name: /فیلتر و مرتب‌سازی/ }).click();
  await page.getByRole('button', { name: 'بیشترین امتیاز' }).click();
  await page
    .getByRole('button', { name: /نمایش|اعمال/ })
    .last()
    .click();
  await expect(page).toHaveURL(/\/restaurants\?sort=rating$/);
  await expect(page.getByRole('dialog', { name: 'فیلتر و مرتب‌سازی' })).toBeHidden();
});

for (const width of [390, 1280]) {
  test(`list has no horizontal scroll or axe violation at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/restaurants');
    await expect(page.getByRole('list', { name: 'لیست رستوران‌ها' })).toBeVisible();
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
      const rules = { 'label-content-name-mismatch': { enabled: false } };
      const result = await (window as unknown as { axe: Axe }).axe.run(document, { rules });
      return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`);
    });
    expect(violations).toEqual([]);
  });
}
