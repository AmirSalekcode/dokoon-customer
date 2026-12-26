import { expect, test } from '@playwright/test';
import { BRAND } from '../src/brand/index';

// KAN-126 (S0.2): the empty public-site shell boots Persian RTL with Yekan Bakh, light only.
test('boots Persian RTL with Yekan Bakh, marked as the site', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('main')).toBeVisible();
  const html = page.locator('html');
  await expect(html).toHaveAttribute('dir', 'rtl');
  await expect(html).toHaveAttribute('lang', 'fa');
  await expect(html).toHaveAttribute('data-app', 'site');
  await expect(page).toHaveTitle(`سفارش آنلاین غذا | ${BRAND.name}`); // KAN-179: every page names itself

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

// D-188 (KAN-182): the apps' light/dark theme — the device's choice until the footer switch is used.
test('follows a dark device and the footer switch, remembering the choice', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(page.getByRole('main')).toBeVisible();
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(23, 18, 15)');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('dark');

  await page.getByRole('contentinfo').getByRole('button', { name: 'حالت روشن' }).click();
  await expect(html).not.toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(
    'rgb(251, 240, 230)',
  );
  await page.reload();
  await expect(page.getByRole('main')).toBeVisible();
  await expect(html).not.toHaveAttribute('data-theme', 'dark');
});

test('is light on a light device until dark is chosen', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'dark');
  await page.getByRole('contentinfo').getByRole('button', { name: 'حالت تیره' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => localStorage.getItem('dk-theme'))).toBe('dark');
});

test('deep links get the site shell (SPA fallback)', async ({ page }) => {
  await page.goto('/restaurants/some-place');
  await expect(page.locator('html')).toHaveAttribute('data-app', 'site');
  await expect(page.getByRole('main')).toBeVisible();
});
