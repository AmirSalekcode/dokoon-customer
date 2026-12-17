import { expect, test } from '@playwright/test';

// KAN-211: the shell at 1280 (fixed sidebar) and 390 (drawer: focus inside, Escape and «back» close it).
test.beforeEach(async ({ context }) => {
  // The mock API reads its session from this cookie (stands for the server's HttpOnly cookie).
  await context.addCookies([{ name: 'dk_mock_admin', value: 'a1', url: 'http://127.0.0.1' }]);
});

test('menu, page title and account menu in the shell', async ({ page }, info) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'داشبورد' })).toBeVisible();
  const menuButton = page.getByRole('button', { name: 'باز کردن منو' });
  const nav = page.getByRole('navigation', { name: 'منوی اصلی' });

  if (info.project.name.includes('desktop')) {
    await expect(menuButton).toBeHidden();
    await expect(nav.getByRole('link', { name: 'داشبورد' })).toHaveAttribute('aria-current', 'page');
  } else {
    await expect(menuButton).toBeVisible();
    await expect(nav).toBeHidden();

    await menuButton.click();
    const drawer = page.getByRole('dialog', { name: 'منوی اصلی' });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole('button', { name: 'بستن منو' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(menuButton).toBeFocused();

    await menuButton.click();
    await expect(drawer).toBeVisible();
    await page.goBack();
    await expect(drawer).toBeHidden();
    await expect(page).toHaveURL(/\/$/);
  }

  await page.getByRole('button', { name: 'حساب کاربری امیر (مؤسس)' }).click();
  await expect(page.getByRole('menuitem', { name: 'تغییر رمز عبور' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toBeHidden();
});
