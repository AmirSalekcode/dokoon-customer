import { expect, test } from '@playwright/test';

// KAN-139 (S3.2) + KAN-182: footer links, the demo-only seal placeholder, the design layout and back-to-top.
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('footer links navigate and back returns', async ({ page }) => {
  await page.goto('/');
  const footer = page.getByRole('contentinfo');
  await expect(footer.getByText('ساخته‌شده برای شهرهای ما')).toBeVisible();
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

test('the footer columns sit side by side above 960px', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 844 });
  await page.goto('/');
  const headings = page.getByRole('contentinfo').getByRole('heading');
  await expect(headings.first()).toBeVisible();
  const tops = await headings.evaluateAll((els) =>
    els.map((el) => Math.round(el.getBoundingClientRect().top)),
  );
  expect(new Set(tops).size).toBe(1);
});

test('phones get the three link columns in one row under the brand', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const headings = page.getByRole('contentinfo').getByRole('heading');
  await expect(headings).toHaveCount(3);
  const tops = await headings.evaluateAll((els) =>
    els.map((el) => Math.round(el.getBoundingClientRect().top)),
  );
  expect(new Set(tops).size).toBe(1);
});

test('the back-to-top button appears after scrolling and returns to the top', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('main')).toBeVisible();
  const top = page.getByRole('button', { name: 'رفتن به بالای صفحه' });
  await expect(top).toHaveCount(0);
  // Under load the home data may still be loading; scroll once the page is long enough to scroll.
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollHeight / innerHeight))
    .toBeGreaterThan(2);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(top).toBeVisible();
  await top.click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.locator('#site-main')).toBeFocused();
  await expect(top).toHaveCount(0);
});

// KAN-194: the owner saw only the top of the giant DOKOON; every letter must be inside the footer.
for (const width of [390, 1440]) {
  test(`the footer wordmark shows whole at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    // both boxes in one step: the page scrolls smoothly, so separate reads could see different offsets
    const box = await page.getByRole('contentinfo').evaluate((footer) => {
      const mark = [...footer.querySelectorAll('svg[aria-hidden="true"]')].at(-1)!;
      const f = footer.getBoundingClientRect();
      const m = mark.getBoundingClientRect();
      return {
        h: m.height,
        top: m.top - f.top,
        bottom: f.bottom - m.bottom,
        start: m.left - f.left,
        end: f.right - m.right,
      };
    });
    expect(box.h).toBeGreaterThan(20);
    expect(box.top).toBeGreaterThanOrEqual(0);
    expect(box.bottom).toBeGreaterThanOrEqual(-0.5);
    expect(box.start).toBeGreaterThanOrEqual(0);
    expect(box.end).toBeGreaterThanOrEqual(-0.5);
  });
}
