import { expect, test } from '@playwright/test';

// Owner request 2026-11-28: on launch, a white screen where an orange courier on a motorbike rides in and
// out (~2.2 s, shaded 3D-style scooter as in the owner's reference video), then the app. Decorative only: never blocks taps, skipped under reduced motion.
test('entry animation: white screen, orange bike, gone in under three seconds', async ({ page }) => {
  await page.goto('/');
  const splash = page.getByTestId('entry-splash');
  await expect(splash).toBeVisible();
  const colors = await splash.evaluate((el) => ({
    bg: getComputedStyle(el).backgroundColor,
    // The scooter body's main tone is the brand orange.
    bike: getComputedStyle(el.querySelector('svg linearGradient#dks-body stop:nth-child(2)')!).stopColor,
  }));
  expect(colors.bg).toBe('rgb(255, 255, 255)');
  expect(colors.bike).toBe('rgb(228, 80, 30)');
  await expect(splash).toHaveCount(0, { timeout: 3000 });
  await expect(page.getByRole('heading', { name: 'ورود به اپ پیک' })).toBeVisible();
});

test('the login form works while the animation is still playing (no blocked taps)', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('entry-splash')).toHaveCSS('pointer-events', 'none');
});

test('reduced motion: no animation at all', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'ورود به اپ پیک' })).toBeVisible();
  await expect(page.getByTestId('entry-splash')).toHaveCount(0);
});
