import { expect, test } from '@playwright/test';

// KAN-126 (S0.2): the empty public-site shell boots Persian RTL with Yekan Bakh, light only.
test('boots Persian RTL with Yekan Bakh, marked as the site', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('main')).toBeVisible();
  const html = page.locator('html');
  await expect(html).toHaveAttribute('dir', 'rtl');
  await expect(html).toHaveAttribute('lang', 'fa');
  await expect(html).toHaveAttribute('data-app', 'site');
  await expect(page).toHaveTitle('سفارش آنلاین غذا | دکون'); // KAN-179: every page names itself

  expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toContain('Yekan Bakh');
  // Load faces explicitly: the browser fetches a weight only when text uses it.
  for (const weight of [300, 400, 500, 700, 800]) {
    const faces = await page.evaluate(
      (w) => document.fonts.load(`${w} 16px "Yekan Bakh"`).then((f) => f.length),
      weight,
    );
    expect(faces, `Yekan Bakh ${weight}`).toBeGreaterThan(0);
  }
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test('has no dark theme, even with a saved dark choice or a dark device', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => {
    try {
      localStorage.setItem('dk-theme', 'dark');
    } catch {
      /* storage blocked: nothing to set */
    }
  });
  await page.goto('/');
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'dark');
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe('rgb(251, 240, 230)');
});

test('deep links get the site shell (SPA fallback)', async ({ page }) => {
  await page.goto('/restaurants/some-place');
  await expect(page.locator('html')).toHaveAttribute('data-app', 'site');
  await expect(page.getByRole('main')).toBeVisible();
});
