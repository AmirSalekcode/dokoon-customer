import { expect, test } from '@playwright/test';

// KAN-130 (S1.2): short staggered entrance, skippable splash once per session, desktop-only cursor glow.
const splash = '[data-testid="entry-splash"]';
const glow = '[data-cursor-glow]';

test('nothing animates under reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.locator(splash)).toHaveCount(0);
  await expect(page.locator(glow)).toHaveCount(0);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test('the splash shows once per session and a tap skips it', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator(splash)).toBeVisible();
  await page.locator(splash).click();
  await expect(page.locator(splash)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.locator(splash)).toHaveCount(0);
});

test('every entrance ends within one second', async ({ page }) => {
  await page.goto('/');
  const items = page.locator('[data-reveal]');
  await expect(items.first()).toBeAttached();
  const ends = await items.evaluateAll((els) =>
    els.map((el) => {
      const s = getComputedStyle(el);
      return (parseFloat(s.animationDelay) + parseFloat(s.animationDuration)) * 1000;
    }),
  );
  for (const ms of ends) expect(ms).toBeLessThanOrEqual(1000);
});

test('the cursor glow is for mouse pointers only', async ({ page, isMobile }) => {
  await page.goto('/');
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.locator(glow)).toHaveCount(isMobile ? 0 : 1);
});
