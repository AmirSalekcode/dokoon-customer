import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { BRAND } from '../src/brand/index';

// KAN-140 (S3.3): the landing page in the three sizes, its calls to action and accessibility.
const axeSource = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

for (const width of [390, 768, 1280]) {
  test(`home has no horizontal scroll or axe violation at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    await expect(page.getByRole('list', { name: 'رستوران‌های شهر شما' })).toBeVisible();
    await expect(page.getByRole('list', { name: `${BRAND.name} در یک نگاه` })).toBeVisible();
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
      // The shared RestaurantCard names its button with the restaurant only (docs/site-components.md).
      const rules = { 'label-content-name-mismatch': { enabled: false } };
      const result = await (window as unknown as { axe: Axe }).axe.run(document, { rules });
      return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`);
    });
    expect(violations).toEqual([]);
  });
}

test('calls to action navigate inside the app and back returns', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => ((window as unknown as { __same?: boolean }).__same = true));
  await page.getByRole('link', { name: 'درخواست همکاری رستوران' }).click();
  await expect(page).toHaveURL(/\/apply\?kind=restaurant$/);
  // No full reload: the page object survived.
  expect(await page.evaluate(() => (window as unknown as { __same?: boolean }).__same)).toBe(true);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole('link', { name: 'دیدن همه‌ی رستوران‌ها' }).click();
  await expect(page).toHaveURL(/\/restaurants$/);
});

// KAN-184: design parity — «راهنمای نصب» opens the home install section; the route line sits above the steps.
test('«راهنمای نصب» scrolls to the install section and the route line is drawn', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByRole('link', { name: 'راهنمای نصب' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('region', { name: 'راهنمای نصب اپ' })).toBeInViewport();
  const route = page.getByRole('region', { name: 'سه قدم تا غذا' }).locator('[data-route-line]');
  await expect(route).toBeAttached();
  expect(await route.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThan(0);
});

// KAN-198: each platform tile on the app card opens its own tab of the install guide.
test('«نصب روی اندروید» opens the Android tab with Bazaar, Myket and the direct APK', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: /^نصب روی آیفون/ }).click();
  await expect(page.getByRole('tab', { name: 'آیفون' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('link', { name: /^نصب روی اندروید/ }).click();
  const tab = page.getByRole('tab', { name: 'اندروید' });
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  await expect(tab).toBeInViewport();
  const panel = page.getByRole('tabpanel');
  for (const way of ['دریافت از بازار', 'دریافت از مایکت', 'دانلود مستقیم (APK)']) {
    await expect(panel.getByText(way)).toBeVisible();
  }
});

// KAN-198 (owner): the demo build shows the Android ways as real download buttons (sample links, mock only).
test('the Android tab of the demo build offers Bazaar, Myket and APK as links', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: /^نصب روی اندروید/ }).click();
  const panel = page.getByRole('tabpanel');
  for (const way of [/دریافت از بازار/, /دریافت از مایکت/, /دانلود مستقیم/]) {
    await expect(panel.getByRole('link', { name: way })).toBeVisible();
  }
});
