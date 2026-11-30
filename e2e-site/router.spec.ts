import { expect, test, type Page } from '@playwright/test';

// KAN-134 (S2.1): real URLs, exact back, deep links.
type Router = { go: (n: string, p?: Record<string, string>) => void };

const nav = (page: Page, name: string, params?: Record<string, string>) =>
  page.evaluate(
    ([n, p]) =>
      (window as unknown as { __dkSiteRouter: Router }).__dkSiteRouter.go(n as string, p as undefined),
    [name, params] as const,
  );

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('browser back returns to the exact previous page', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-route="home"]')).toBeVisible();
  await nav(page, 'restaurants');
  await expect(page).toHaveURL(/\/restaurants$/);
  await nav(page, 'restaurant', { id: '7' });
  await expect(page).toHaveURL(/\/r\/7$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/restaurants$/);
  await expect(page.locator('[data-route="restaurants"]')).toBeVisible();
  await page.goBack();
  await expect(page.locator('[data-route="home"]')).toBeVisible();
});

test('a protected deep link asks to log in first, keeping the target', async ({ page }) => {
  await page.goto('/orders/9');
  await expect(page).toHaveURL(/\/login\?after=%2Forders%2F9$/);
  await expect(page.locator('[data-route="login"]')).toBeVisible();
});

test('an unknown path shows the not-found page with a way home', async ({ page }) => {
  await page.goto('/no-such-page');
  await expect(page.locator('[data-route="notfound"]')).toBeVisible();
  await page.getByRole('button', { name: 'بازگشت به خانه' }).click();
  await expect(page.locator('[data-route="home"]')).toBeVisible();
});
