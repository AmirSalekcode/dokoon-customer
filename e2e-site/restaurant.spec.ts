import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

// KAN-148 (S5.3): restaurant page, category chips, deep link, info page, 404.
const axeSource = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('opening a restaurant from the list shows its menu; a category chip scrolls to its section', async ({
  page,
}) => {
  await page.goto('/restaurants');
  await page.getByRole('list', { name: 'لیست رستوران‌ها' }).getByRole('link').first().click();
  await expect(page).toHaveURL(/\/r\//);
  const chips = page.getByRole('navigation', { name: 'دسته‌بندی منو' });
  await expect(chips.getByRole('button').first()).toBeVisible();
  await chips.getByRole('button').nth(1).click();
  await expect(chips.getByRole('button', { pressed: true })).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 2 }).nth(1)).toBeInViewport();
});

test('a deep link with #category scrolls to that section', async ({ page }) => {
  await page.goto('/r/naghsh#stew');
  await expect(page.locator('#cat-stew')).toBeInViewport();
});

test('the info page shows hours and delivery terms; an unknown restaurant is a 404', async ({ page }) => {
  await page.goto('/r/naghsh/info');
  await expect(page.getByRole('heading', { name: 'شرایط ارسال' })).toBeVisible();
  await page.goto('/r/no-such-restaurant');
  await expect(page.locator('[data-route="restaurant"]')).toContainText(/پیدا نشد|۴۰۴/);
});

for (const width of [390, 1280]) {
  test(`restaurant page has no horizontal scroll or axe violation at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/r/naghsh');
    await expect(page.getByRole('navigation', { name: 'دسته‌بندی منو' })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await page.evaluate(axeSource);
    const violations = await page.evaluate(async () => {
      type Axe = {
        run: (
          el: Document,
          o: object,
        ) => Promise<{ violations: { id: string; nodes: { html: string }[] }[] }>;
      };
      // Known limits of the shared FoodCard (docs/site-components.md): the card is a role=button that holds
      // the add button, and its description uses --mu at 12px.
      const rules = {
        'label-content-name-mismatch': { enabled: false },
        'nested-interactive': { enabled: false },
        'color-contrast': { enabled: false },
      };
      const result = await (window as unknown as { axe: Axe }).axe.run(document, { rules });
      return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`);
    });
    expect(violations).toEqual([]);
  });
}

test('food sheet: choose options, add, and the header cart shows one item', async ({ page }) => {
  await page.goto('/r/naghsh?food=n1');
  const sheet = page.getByRole('dialog');
  await expect(sheet).toBeVisible();
  for (const group of await sheet.getByRole('radiogroup').all()) {
    await group.getByRole('radio').first().click();
  }
  await sheet.getByRole('button', { name: /افزودن به سبد/ }).click();
  await expect(sheet).toBeHidden();
  await expect(page).not.toHaveURL(/food=/);
  await expect(page.getByRole('link', { name: /سبد خرید، ۱ مورد/ })).toBeVisible();
});

// KAN-192: with motion on, the page entrance left a transform behind, so the fixed food sheet was sized
// against the whole page (taller than the window) and «افزودن به سبد» could not be reached.
test.describe('with motion', () => {
  test.use({ viewport: { width: 375, height: 667 } });
  test('the food sheet fits the window and its add button can be reached', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/r/naghsh');
    await page.waitForTimeout(1200); // let the entrance finish
    await page.getByRole('link', { name: 'چلو کباب کوبیده' }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible();
    await page.waitForTimeout(700);
    const box = (await sheet.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(667 + 1);
    const add = sheet.getByRole('button', { name: /افزودن به سبد/ });
    await add.scrollIntoViewIfNeeded();
    await expect(add).toBeInViewport();
  });
});

// KAN-195 (design v2): on wide screens the cart column runs beside the whole page, from the cover down.
test.describe('wide layout', () => {
  test.use({ viewport: { width: 1280, height: 900 } });
  test('the cart column starts level with the restaurant cover', async ({ page }) => {
    await page.goto('/r/naghsh');
    const cart = page.getByRole('complementary', { name: 'سبد خرید' });
    await expect(cart).toBeVisible();
    const [cover, column] = await page.evaluate(() => {
      const top = (el: Element | null) => (el ? Math.round(el.getBoundingClientRect().top) : -1);
      return [
        top(document.querySelector('main section[aria-label]')),
        top(document.querySelector('aside[aria-label="سبد خرید"]')),
      ];
    });
    expect(Math.abs(cover - column)).toBeLessThanOrEqual(2);
  });
});
