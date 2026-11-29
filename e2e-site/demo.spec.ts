import { expect, test } from '@playwright/test';

// KAN-128: the E2E build is a mock build, so the design sample data is loaded (dev tools / later screens).
// The production build has none of it: scripts/check-no-demo.mjs in CI.
test('the mock site build loads the design sample data', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('main')).toBeVisible();
  const phone = await page.waitForFunction(
    () =>
      (window as unknown as { __dkSiteDemo?: { ownerAccount: { phone: string } } }).__dkSiteDemo?.ownerAccount
        .phone,
  );
  expect(await phone.jsonValue()).toBe('09130000001');
});
