import { expect, test } from '@playwright/test';

// KAN-147 (S5.2): search keeps q in the URL; a food result opens its restaurant with the food overlay.
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('typing searches, a food result opens the restaurant with the food in the URL, back returns', async ({
  page,
}) => {
  await page.goto('/search');
  await page.getByRole('searchbox').fill('کباب');
  await expect(page).toHaveURL(/\/search\?q=/);
  await expect(page.getByRole('heading', { name: 'غذاها' })).toBeVisible();

  const food = page.getByRole('region', { name: 'غذاها' }).getByRole('button').first();
  await food.click();
  await expect(page).toHaveURL(/\/r\/[^?]+\?food=/);

  await page.goBack();
  await expect(page).toHaveURL(/\/search\?q=/);
  await expect(page.getByRole('searchbox')).toHaveValue('کباب');
  await expect(page.getByRole('heading', { name: 'غذاها' })).toBeVisible();
});

test('a hostile query is shown as text', async ({ page }) => {
  await page.goto('/search?q=' + encodeURIComponent('<img src=x onerror=alert(1)>'));
  await expect(page.getByText('<img src=x onerror=alert(1)>').first()).toBeVisible();
  await expect(page.locator('img[src="x"]')).toHaveCount(0);
});

test('the header search icon opens the search page', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'جست‌وجو' }).first().click();
  await expect(page).toHaveURL(/\/search$/);
});
