import { expect, test } from '@playwright/test';

// KAN-147 (S5.2): search keeps q in the URL; a food result opens its restaurant with the food overlay.
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('typing searches, a food result opens the restaurant with the food in the URL, back returns', async ({
  page,
}) => {
  await page.goto('/search');
  await page.getByRole('main').getByRole('searchbox').fill('کباب');
  await expect(page).toHaveURL(/\/search\?q=/);
  await expect(page.getByRole('heading', { name: 'غذاها' })).toBeVisible();

  const food = page.getByRole('region', { name: 'غذاها' }).getByRole('button').first();
  await food.click();
  await expect(page).toHaveURL(/\/r\/[^?]+\?food=/);

  await page.goBack();
  await expect(page).toHaveURL(/\/search\?q=/);
  await expect(page.getByRole('main').getByRole('searchbox')).toHaveValue('کباب');
  await expect(page.getByRole('heading', { name: 'غذاها' })).toBeVisible();
});

test('a hostile query is shown as text', async ({ page }) => {
  await page.goto('/search?q=' + encodeURIComponent('<img src=x onerror=alert(1)>'));
  await expect(page.getByText('<img src=x onerror=alert(1)>').first()).toBeVisible();
  await expect(page.locator('img[src="x"]')).toHaveCount(0);
});

// D-191 (KAN-185): as in the design, the header search filters the restaurant list (GET /restaurants?q=).
test('the header search opens the restaurant list filtered by the query', async ({ page }) => {
  await page.goto('/');
  const banner = page.getByRole('banner');
  // Below 961px the field is in the menu panel (design, D-190).
  const menu = banner.getByRole('button', { name: 'منو', exact: true });
  await expect(banner.getByRole('link', { name: 'سبد خرید' })).toBeVisible();
  if ((await banner.getByRole('searchbox').count()) === 0) await menu.click();
  await banner.getByRole('searchbox', { name: 'جست‌وجو' }).fill('کباب');
  await banner.getByRole('button', { name: 'جست‌وجو', exact: true }).click();
  await expect(page).toHaveURL(/\/restaurants\?q=/);
  const main = page.getByRole('main');
  await expect(main.getByRole('searchbox', { name: 'دنبال چه رستوران یا غذایی؟' })).toHaveValue('کباب');
  // The mock matches name, subtitle and dishes: the burger place drops out.
  const list = main.getByRole('list', { name: 'لیست رستوران‌ها' });
  await expect(list.getByText('کباب‌سرای نقش‌جهان')).toBeVisible();
  await expect(list.getByText('برگر لاین')).toHaveCount(0);
});
