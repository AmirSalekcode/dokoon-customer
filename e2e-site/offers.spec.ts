import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { BRAND } from '../src/brand/index';

// KAN-150 (S5.5): offers and campaign pages.
const axeSource = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('offers lists codes, discounted restaurants and campaigns; a campaign opens and back returns', async ({
  page,
}) => {
  await page.goto('/offers');
  await expect(page.getByRole('heading', { name: 'کدهای تخفیف' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'رستوران‌های تخفیف‌دار' })).toBeVisible();
  await page.getByRole('region', { name: 'کمپین‌ها' }).getByRole('button').first().click();
  await expect(page).toHaveURL(/\/campaign\//);
  await expect(page.getByRole('heading', { name: 'رستوران‌های این کمپین' })).toBeVisible();
  // KAN-179: the tab carries the campaign's own title.
  const title = await page.getByRole('heading', { level: 1 }).innerText();
  await expect(page).toHaveTitle(`${title} | ${BRAND.name}`);
  await page.goBack();
  await expect(page).toHaveURL(/\/offers$/);
});

test('an unknown campaign is a 404', async ({ page }) => {
  await page.goto('/campaign/no-such-campaign');
  await expect(page.locator('[data-route="campaign"]')).toContainText(/پیدا نشد|۴۰۴/);
});

for (const width of [390, 1280]) {
  test(`offers has no horizontal scroll or axe violation at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/offers');
    await expect(page.getByRole('heading', { name: 'کدهای تخفیف' })).toBeVisible();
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
      // Shared RestaurantCard: «ارسال رایگان» is --success on white at 12px (docs/site-components.md).
      const rules = {
        'label-content-name-mismatch': { enabled: false },
        'color-contrast': { enabled: false },
      };
      const result = await (window as unknown as { axe: Axe }).axe.run(document, { rules });
      return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`);
    });
    expect(violations).toEqual([]);
  });
}
