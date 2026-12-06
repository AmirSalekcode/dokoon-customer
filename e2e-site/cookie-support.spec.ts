import { axe, expect, test } from './lib/fixtures';
import { CUSTOMER_PHONE, LoginPage } from './lib/pages';

// KAN-177 (D-186) + KAN-183 (D-189): the cookie banner and settings; the support page's message form.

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
    await notice.getByRole('button', { name: 'فقط ضروری' }).click();
    await expect(notice).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('dk-site-consent'))).toBe('necessary');
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(notice).toHaveCount(0);
  });

  // KAN-183 (D-189): the settings dialog from the banner, saved with a toast.
  test('«تنظیمات» opens the cookie settings and saves the analytics choice', async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('dk-site-intro', '1'));
    await page.goto('/');
    const notice = page.getByRole('dialog', { name: 'درباره‌ی کوکی‌ها' });
    await notice.getByRole('button', { name: 'تنظیمات' }).click();
    const dialog = page.getByRole('dialog', { name: 'تنظیمات کوکی' });
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(/\?dlg=cookies$/);
    await expect(notice).toHaveCount(0);
    await expect(dialog.getByRole('switch', { name: 'ضروری' })).toBeDisabled();
    expect(await axe(page)).toEqual([]);
    await dialog.getByRole('switch', { name: 'تحلیلی' }).click();
    await dialog.getByRole('button', { name: 'ذخیره‌ی انتخاب' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('انتخاب شما ذخیره شد')).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
    expect(await page.evaluate(() => localStorage.getItem('dk-site-consent'))).toBe('all');
    await expect(notice).toHaveCount(0);
  });

  test('«توضیح بیشتر» opens the cookie policy', async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('dk-site-intro', '1'));
    await page.goto('/');
    await page
      .getByRole('dialog', { name: 'درباره‌ی کوکی‌ها' })
      .getByRole('link', { name: 'توضیح بیشتر' })
      .click();
    await expect(page).toHaveURL(/\/cookies$/);
    await expect(page.getByRole('heading', { level: 1, name: 'سیاست کوکی' })).toBeVisible();
    await expect(page.getByText('کوکی‌های تحلیلی').first()).toBeVisible();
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

test('the footer «تنظیمات کوکی» reopens the settings with the saved choice; back closes it', async ({
  page,
}) => {
  await page.goto('/about');
  await page.getByRole('contentinfo').getByRole('button', { name: 'تنظیمات کوکی' }).click();
  const dialog = page.getByRole('dialog', { name: 'تنظیمات کوکی' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toBeFocused();
  await expect(dialog.getByRole('switch', { name: 'تحلیلی' })).not.toBeChecked();
  await page.goBack();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/\/about$/);
  await expect(page.getByRole('dialog', { name: 'درباره‌ی کوکی‌ها' })).toHaveCount(0);
});
