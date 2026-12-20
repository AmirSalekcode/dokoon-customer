import { expect, test } from '@playwright/test';

// KAN-238: one smoke across the whole panel. Sign in through the real three-step form (mock API), then open
// every menu item from the menu itself (the sidebar at 1280, the drawer at 390): each shows its own title, the
// page does not scroll sideways, and nothing is logged as an error.
test('sign in and open every menu item', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/login');
  await page.getByLabel('موبایل یا ایمیل').fill('۰۹۱۳۰۰۰۰۰۰۱');
  await page.getByRole('button', { name: 'ادامه' }).click();
  await page.getByLabel('رمز عبور').fill('Dokoon@1405');
  await page.getByRole('button', { name: 'تأیید رمز' }).click();
  await page.getByLabel('کد پیامک (۶ رقم)').fill('123456');
  await page.getByRole('button', { name: 'ورود' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'داشبورد' })).toBeVisible();

  const mobile = info.project.name.includes('mobile');
  const nav = page.getByRole('navigation', { name: 'منوی اصلی' });
  if (mobile) await page.getByRole('button', { name: 'باز کردن منو' }).click();
  const items = await nav
    .locator('a')
    .evaluateAll((as) =>
      as.map((a) => ({ label: a.textContent?.trim() ?? '', href: a.getAttribute('href') ?? '' })),
    );
  if (mobile) await page.keyboard.press('Escape');
  // super admin: every group, including the three «مدیریت» screens built last
  expect(items.length).toBeGreaterThanOrEqual(22);
  for (const label of ['شهرها و محدوده‌ها', 'ادمین‌ها و دسترسی‌ها', 'تنظیمات عمومی', 'گزارش فعالیت']) {
    expect(items.map((i) => i.label)).toContain(label);
  }

  for (const item of items) {
    if (mobile) await page.getByRole('button', { name: 'باز کردن منو' }).click();
    await nav.getByRole('link', { name: item.label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${item.href.split('?')[0]}(\\?|$)`));
    await expect(page.getByRole('heading', { level: 1, name: item.label })).toBeVisible();
    await expect(page.locator('main')).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `${item.label} scrolls sideways`).toBeLessThanOrEqual(1);
  }
  // not counted: the live-orders socket (no server behind the static preview; the screen polls instead), the 401
  // of the signed-out probe and requests cancelled by moving on to the next page. Script errors and React
  // warnings are counted.
  expect(errors.filter((e) => !/WebSocket|Failed to load resource/.test(e))).toEqual([]);
});
