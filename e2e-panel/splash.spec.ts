import { expect, test } from '@playwright/test';
import { BRAND } from '../src/brand/index';

// D-148: the shared entry animation (white screen, the app's 3D-style character, ~1.6–2.2 s). Decorative only:
// never blocks taps, gone in under 3 s, skipped under reduced motion.
test('entry animation: white screen with the character, then gone', async ({ page }) => {
  await page.goto('/');
  const splash = page.getByTestId('entry-splash');
  await expect(splash).toBeVisible();
  await expect(splash).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(splash).toHaveCSS('pointer-events', 'none');
  await expect(splash).toHaveAttribute('data-motion', 'walk');
  await expect(splash.locator('svg').first()).toBeVisible();
  await expect(splash).toContainText(`${BRAND.name} رستوران`);
  await expect(splash).toHaveCount(0, { timeout: 3000 });
});

test('reduced motion: no animation at all', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('#root')).not.toBeEmpty();
  await expect(page.getByTestId('entry-splash')).toHaveCount(0);
});
