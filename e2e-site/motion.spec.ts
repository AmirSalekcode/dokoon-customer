import { expect, test } from '@playwright/test';

// KAN-130 (S1.2) + KAN-239: top-down entrance cascade, skippable splash once per session, desktop-only cursor glow.
const splash = '[data-testid="entry-splash"]';
const glow = '[data-cursor-glow]';

test('nothing animates under reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.locator(splash)).toHaveCount(0);
  await expect(page.locator(glow)).toHaveCount(0);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test('the splash shows once per session and a tap skips it', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator(splash)).toBeVisible();
  await page.locator(splash).click();
  await expect(page.locator(splash)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.locator(splash)).toHaveCount(0);
});

/** Records every Web Animation the page starts: element top, delay, duration and fill. */
async function recordAnimations(page: import('@playwright/test').Page) {
  await page.addInitScript(() => {
    const calls: { top: number; delay: number; duration: number; fill: string; inMain: boolean }[] = [];
    (window as unknown as { __anims: typeof calls }).__anims = calls;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (this: Element, frames, options) {
      const o = (typeof options === 'object' ? options : {}) as KeyframeAnimationOptions;
      calls.push({
        top: this.getBoundingClientRect().top,
        delay: Number(o.delay ?? 0),
        duration: Number(o.duration ?? 0),
        fill: String(o.fill ?? ''),
        inMain: !!this.closest('#site-main'),
      });
      return animate.call(this, frames, options);
    };
  });
}
const cascade = (page: import('@playwright/test').Page) =>
  page.evaluate(() =>
    (
      window as unknown as {
        __anims: { top: number; delay: number; duration: number; fill: string; inMain: boolean }[];
      }
    ).__anims.filter((a) => a.inMain),
  );

// KAN-239 (owner): on entering, the page fills from the top down, block by block, in under a second.
test('the page fills from the top down, block by block, within one second', async ({ page }) => {
  await recordAnimations(page);
  await page.goto('/');
  await page.locator(splash).click();
  await expect.poll(async () => (await cascade(page)).length).toBeGreaterThan(4);
  const runs = await cascade(page);
  const byDelay = [...runs].sort((a, b) => a.delay - b.delay);
  expect(byDelay.at(-1)!.top).toBeGreaterThan(byDelay[0].top);
  expect(new Set(runs.map((r) => r.delay)).size).toBeGreaterThan(4);
  for (const r of runs) {
    expect(r.fill).toBe('backwards');
    expect(r.delay + r.duration).toBeLessThanOrEqual(1000);
  }
  // the entrance runs out (the page's own looping CSS art aside), so nothing is left half-visible
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document
            .getAnimations()
            .filter((a) => !(a instanceof CSSAnimation) && !(a instanceof CSSTransition)).length,
      ),
    )
    .toBe(0);
});

test('opening a page shows its skeleton, then the page fills in', async ({ page }) => {
  await recordAnimations(page);
  await page.goto('/');
  await page.locator(splash).click();
  await page.evaluate(() => ((window as unknown as { __anims: unknown[] }).__anims.length = 0));
  await page.getByRole('link', { name: /دیدن رستوران‌های/ }).click();
  await expect(page.locator('[data-skeleton="grid"]')).toBeVisible();
  await expect(page.locator('[data-skeleton]')).toHaveCount(0);
  await expect.poll(async () => (await cascade(page)).length).toBeGreaterThan(4);
});

test('the cursor glow is for mouse pointers only', async ({ page, isMobile }) => {
  await page.goto('/');
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.locator(glow)).toHaveCount(isMobile ? 0 : 1);
});
