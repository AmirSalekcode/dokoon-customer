import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// KAN-138 (S3.1): the header in the three sizes; sign-in stays visible on a phone.
const SIZES = [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1280, height: 800 },
];
const axeSource = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');

async function violations(page: Page) {
  await page.evaluate(axeSource);
  return page.evaluate(async () => {
    type Axe = { run: (el: Element) => Promise<{ violations: { id: string }[] }> };
    const result = await (window as unknown as { axe: Axe }).axe.run(document.querySelector('header')!);
    return result.violations.map((v) => v.id);
  });
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

for (const size of SIZES) {
  test(`sign-in is visible and tappable at ${size.width}px`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto('/');
    const login = page.getByRole('banner').getByRole('link', { name: 'ورود' });
    await expect(login).toBeVisible();
    const box = (await login.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(48);
    expect(box.width).toBeGreaterThanOrEqual(48);
    expect(await violations(page)).toEqual([]);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await login.click();
    await expect(page).toHaveURL(/\/login$/);
  });
}

test('phone menu: keyboard, Escape and browser back', async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await page.goto('/');
  const toggle = page.getByRole('button', { name: 'منو', exact: true });
  await toggle.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('dialog', { name: 'منوی سایت' });
  await expect(menu).toBeFocused();
  expect(await violations(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(toggle).toBeFocused();

  await toggle.click();
  await page.goBack();
  await expect(menu).toBeHidden();

  await toggle.click();
  await menu.getByRole('link', { name: 'رستوران‌ها' }).click();
  await expect(page).toHaveURL(/\/restaurants$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
});

test('a signed-in customer is greeted and sees the account menu', async ({ page, context, baseURL }) => {
  await context.addCookies([
    { name: 'dk_csrf', value: 'e2e', url: baseURL! },
    { name: 'dk_mock_sid', value: 'customer', url: baseURL! },
  ]);
  await page.goto('/');
  await page.getByRole('button', { name: /سلام .+ عزیز/ }).click();
  await page.getByRole('banner').getByRole('link', { name: 'سفارش‌ها' }).click();
  await expect(page).toHaveURL(/\/orders$/);
});

test('skip link jumps to the content', async ({ page }) => {
  await page.goto('/');
  // The mock build renders after the mock API starts.
  await expect(page.getByRole('banner')).toBeVisible();
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'پرش به محتوا' });
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  await expect(page).toHaveURL(/\/$/);
});
