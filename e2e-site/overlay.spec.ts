import { expect, test, type Page } from '@playwright/test';

// KAN-137 (S2.4): bottom sheet on phones, centred modal from 768px; back closes only the overlay.
// The mock build carries a small harness (src/site/mocks/OverlayHarness) until real pages use overlays.
const open = (page: Page, kind: string) =>
  page.evaluate(
    (k) => (window as unknown as { __dkSiteOverlay: (kind: string) => void }).__dkSiteOverlay(k),
    kind,
  );

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/restaurants');
  await expect(page.locator('[data-route="restaurants"]')).toBeVisible();
});

test('back closes the overlay and keeps the page', async ({ page }) => {
  await open(page, 'review');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page).toHaveURL(/\/restaurants\?review=1$/);
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveURL(/\/restaurants$/);
  await expect(page.locator('[data-route="restaurants"]')).toBeVisible();
});

test('the sheet is at the bottom on phones and centred from 768px', async ({ page }) => {
  await open(page, 'review');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const { width, height } = page.viewportSize()!;
  await expect(async () => {
    const box = (await dialog.boundingBox())!;
    if (width < 768) {
      expect(Math.round(box.width)).toBe(width);
      expect(Math.round(box.y + box.height)).toBe(height);
    } else {
      expect(box.width).toBeLessThan(width);
      expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThanOrEqual(2);
      expect(Math.abs(box.y + box.height / 2 - height / 2)).toBeLessThanOrEqual(2);
    }
  }).toPass();
});

test('a confirmation ignores outside clicks, closes with Escape and locks page scroll', async ({ page }) => {
  await open(page, 'confirm');
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toBeVisible();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY)).toBe('hidden');
  await page.mouse.click(5, 5);
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/\/restaurants$/);
});
