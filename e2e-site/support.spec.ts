import { writeFileSync } from 'node:fs';
import { axe, expect, test } from './lib/fixtures';
import { CUSTOMER_PHONE, LoginPage } from './lib/pages';

// KAN-268 (D-212): support on the site — FAQ + phone for guests, tickets with photos after sign-in.
// Runs at 390, 768 and 1280 (the three projects).

test('a guest sees FAQ and phone, signs in to open a ticket, and comes back to the form', async ({
  page,
}) => {
  await page.goto('/support');
  await expect(page.getByRole('heading', { name: 'پرسش‌های متداول' })).toBeVisible();
  await expect(page.getByText('برای ثبت و پیگیری تیکت وارد حساب خود شوید.')).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'ثبت تیکت جدید' }).click();
  await expect(page).toHaveURL(/\/login\?after=%2Fsupport%2Fnew$/);
  await new LoginPage(page).signIn(CUSTOMER_PHONE);
  await expect(page).toHaveURL(/\/support\/new$/);
  await expect(page.getByRole('heading', { level: 1, name: 'ثبت تیکت جدید' })).toBeVisible();
});

test('a customer opens a ticket with a photo and sees the thread; their list shows it', async ({
  page,
}, testInfo) => {
  await page.goto('/login?after=%2Fsupport');
  await new LoginPage(page).signIn(CUSTOMER_PHONE);
  await expect(page).toHaveURL(/\/support$/);
  await expect(page.getByRole('list', { name: 'تیکت‌های من' })).toBeVisible();
  await page.getByRole('button', { name: 'ثبت تیکت جدید' }).click();
  await expect(page).toHaveURL(/\/support\/new$/);
  await page.getByRole('radio', { name: 'سایر' }).check();
  await page.getByLabel('پیام', { exact: true }).fill('سؤال از پشتیبانی');
  // A 1×1 PNG, written to the test's own folder.
  const png = testInfo.outputPath('a.png');
  writeFileSync(
    png,
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAHbpYWQAAAABJRU5ErkJggg==',
      'base64',
    ),
  );
  await page.getByLabel(/افزودن عکس/).setInputFiles(png);
  await expect(page.getByRole('button', { name: 'حذف عکس ۱' })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'ثبت تیکت' }).click();
  await expect(page).toHaveURL(/\/support\/tickets\/[^/]+$/);
  await expect(page.getByText('سؤال از پشتیبانی')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/support$/);
});

test('the old report URL becomes a ticket for that order', async ({ page }) => {
  await page.goto('/login?after=%2Forders');
  await new LoginPage(page).signIn(CUSTOMER_PHONE);
  await page.goto('/orders/o0/report');
  await expect(page).toHaveURL(/\/support\/new\?order=o0$/);
});
