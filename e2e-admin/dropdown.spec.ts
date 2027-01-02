import { expect, test } from '@playwright/test';

// D-276: dropdowns open in the app's theme and the sidebar has one slim bar at the outer edge, full height.
test.beforeEach(async ({ context }) => {
  await context.addCookies([{ name: 'dk_mock_admin', value: 'a1', url: 'http://127.0.0.1' }]);
});

test('a dropdown opens with the theme and is picked by mouse and keyboard', async ({ page }) => {
  await page.goto('/orders');
  const status = page.getByRole('combobox', { name: 'وضعیت' });
  await status.click();
  const option = status.locator('option').nth(2);
  await expect(option).toBeVisible();
  expect(await status.evaluate((e) => getComputedStyle(e).appearance)).toBe('base-select');
  expect(await option.evaluate((e) => getComputedStyle(e).fontFamily)).toContain('Yekan Bakh');
  await option.click();
  await expect(option).toBeHidden();
  const picked = await status.inputValue();
  expect(picked).not.toBe('');

  await status.press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(status).not.toHaveValue(picked);
});

test('the sidebar scrolls as a whole, with its bar on the right', async ({ page }, info) => {
  test.skip(!info.project.name.includes('desktop'), 'a drawer on phones');
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'منوی اصلی' });
  await expect(nav).toBeVisible();
  const box = await nav.evaluate((n) => {
    let e = n.parentElement!;
    while (getComputedStyle(e).overflowY !== 'auto') e = e.parentElement!;
    return {
      height: e.clientHeight,
      scrolls: e.scrollHeight > e.clientHeight,
      dir: getComputedStyle(e).direction,
    };
  });
  expect(box).toEqual({ height: 600, scrolls: true, dir: 'ltr' });
  await nav.getByRole('link').last().scrollIntoViewIfNeeded();
  await expect(nav.getByRole('link').last()).toBeInViewport();
});

// D-277: announcements are themed toasts fixed to the window, so a long page never hides them.
test('a refused sign-in is announced by a toast inside the window', async ({ context, page }) => {
  await context.clearCookies();
  await page.goto('/login');
  await expect(page.getByText('نشست پس از')).toHaveCount(0);
  await page.getByLabel('موبایل یا ایمیل').fill('0912');
  await page.getByRole('button', { name: 'ادامه' }).click();
  await expect(page.getByRole('alert')).toBeInViewport({ ratio: 1 });
});
