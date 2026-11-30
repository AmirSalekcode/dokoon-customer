import { expect, test } from '@playwright/test';

// KAN-139 (S3.2): footer links, mock-server socials and the demo-only seal placeholder.
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('footer links navigate and back returns', async ({ page }) => {
  await page.goto('/');
  const footer = page.getByRole('contentinfo');
  await expect(footer.getByRole('list', { name: 'ما را دنبال کنید' })).toBeVisible();
  await expect(footer.getByText('جای نماد')).toBeVisible();
  await footer.getByRole('link', { name: 'قوانین و مقررات' }).click();
  await expect(page).toHaveURL(/\/terms$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
