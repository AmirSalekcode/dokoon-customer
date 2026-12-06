import { axe, expect, test } from './lib/fixtures';
import { CUSTOMER_PHONE, LoginPage } from './lib/pages';

// KAN-177 (D-160, D-186): the cookie notice on a first visit; the support page's message form.

test.describe('cookie notice', () => {
  // A first visit: nothing in storage (the config pre-closes the notice for the other specs).
  test.use({ storageState: { cookies: [], origins: [] } });

  test('is shown once, does not block the page, and stays closed', async ({ page }) => {
    // The intro splash (sessionStorage, not kept by storageState) would catch the first click under load.
    await page.addInitScript(() => sessionStorage.setItem('dk-site-intro', '1'));
    await page.goto('/');
    const notice = page.getByRole('dialog', { name: 'درباره‌ی کوکی‌ها' });
    await expect(notice).toBeVisible();
    expect(await axe(page)).toEqual([]);
    // Non-blocking: the page under it still works.
    await page.getByRole('banner').getByRole('link', { name: 'ورود / ثبت‌نام' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await notice.getByRole('button', { name: 'متوجه شدم' }).click();
    await expect(notice).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(notice).toHaveCount(0);
  });
});

test('a guest writes to support, signs in, and sends the message', async ({ page }) => {
  await page.goto('/support');
  const box = page.getByLabel('پیام شما');
  await box.fill('سفارشم دیر رسید');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'ارسال پیام' }).click();
  await expect(page).toHaveURL(/\/login\?after=%2Fsupport$/);
  await new LoginPage(page).signIn(CUSTOMER_PHONE);
  await expect(page).toHaveURL(/\/support$/);

  await box.fill('سفارشم دیر رسید');
  await page.getByRole('button', { name: 'ارسال پیام' }).click();
  await expect(page.getByText('پیام شما ارسال شد')).toBeVisible();
  await expect(box).toHaveValue('');
});
