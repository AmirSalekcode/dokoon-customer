import { expect, test } from '@playwright/test';

// KAN-175 (D-159): customer pages never download the restaurant panel's code; it is a lazy route.
for (const url of ['/', '/restaurants']) {
  test(`${url} loads no panel chunk`, async ({ page }) => {
    const scripts: string[] = [];
    page.on('request', (r) => {
      if (r.resourceType() === 'script') scripts.push(new URL(r.url()).pathname);
    });
    await page.goto(url);
    await expect(page.getByRole('main')).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(scripts.length).toBeGreaterThan(0);
    expect(scripts.filter((s) => /\/assets\/Panel/.test(s))).toEqual([]);
  });
}

test('the panel entry does load its own chunk (the check above is not vacuous)', async ({ page }) => {
  const scripts: string[] = [];
  page.on('request', (r) => {
    if (r.resourceType() === 'script') scripts.push(new URL(r.url()).pathname);
  });
  await page.goto('/panel');
  await page.waitForLoadState('networkidle');
  expect(scripts.some((s) => /\/assets\/Panel/.test(s))).toBe(true);
});
