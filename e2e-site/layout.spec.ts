import { expect, test } from '@playwright/test';

// KAN-129 (S1.1): page container (max 1200) and gutters per breakpoint, no horizontal scroll.
const CASES = [
  { width: 390, container: 390, gutter: '16px' },
  { width: 768, container: 768, gutter: '24px' },
  { width: 1280, container: 1200, gutter: '32px' },
  // D-273: 94% of a large screen, at most 1800px
  { width: 1920, container: 1800, gutter: '32px' },
];

for (const c of CASES) {
  test(`container and gutter at ${c.width}px`, async ({ page }) => {
    await page.setViewportSize({ width: c.width, height: 844 });
    await page.goto('/');
    const box = page.locator('[data-container]').first();
    await expect(box).toBeVisible();

    const size = await box.evaluate((el) => {
      const s = getComputedStyle(el);
      return {
        width: Math.round(el.getBoundingClientRect().width),
        start: s.paddingInlineStart,
        end: s.paddingInlineEnd,
      };
    });
    const client = await page.evaluate(() => document.documentElement.clientWidth);
    expect(size).toEqual({ width: Math.min(c.container, client), start: c.gutter, end: c.gutter });

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
