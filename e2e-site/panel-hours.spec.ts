import { expect, test, type Page } from '@playwright/test';

// KAN-165 (S9.3): weekly hours (crossing midnight, several ranges in mock builds) and delivery settings.
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

async function signIn(page: Page, after: string) {
  await page.goto(`/login?after=${encodeURIComponent(after)}`);
  await page.getByRole('radio', { name: 'رستوران‌دار هستم' }).check();
  await page.getByLabel('شماره‌ی موبایل').fill('09130000001');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await page.getByLabel('کد تأیید').fill('1234');
  await expect(page).toHaveURL(new RegExp(`${after}$`));
}

test('22:00–02:00 saves and the page returns to the account', async ({ page }) => {
  await signIn(page, '/panel/hours');
  await expect(page.getByRole('switch', { name: 'باز بودن در شنبه' })).toBeVisible();
  await page.getByRole('combobox', { name: 'ساعت شروع شنبه' }).selectOption('22:00');
  await page.getByRole('combobox', { name: 'ساعت پایان شنبه' }).selectOption('02:00');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'ذخیره‌ی ساعت کاری' }).click();
  await expect(page.getByText('ساعت کاری ذخیره شد')).toBeVisible();
  await expect(page).toHaveURL(/\/panel\/account$/);
});

test('an overlapping second range is a Persian error and blocks saving', async ({ page }) => {
  await signIn(page, '/panel/hours');
  await page.getByRole('combobox', { name: 'ساعت پایان شنبه' }).selectOption('15:00');
  await page.getByRole('button', { name: 'افزودن بازه‌ی دیگر به شنبه' }).click();
  await page.getByRole('combobox', { name: 'ساعت شروع بازه‌ی ۲ شنبه' }).selectOption('14:00');
  await page.getByRole('combobox', { name: 'ساعت پایان بازه‌ی ۲ شنبه' }).selectOption('18:00');
  await expect(page.getByRole('alert')).toHaveText('بازه‌های این روز هم‌پوشانی دارند');
  await expect(page.getByRole('button', { name: 'ذخیره‌ی ساعت کاری' })).toBeDisabled();
  await page.getByRole('combobox', { name: 'ساعت شروع بازه‌ی ۲ شنبه' }).selectOption('18:00');
  await page.getByRole('combobox', { name: 'ساعت پایان بازه‌ی ۲ شنبه' }).selectOption('23:00');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'ذخیره‌ی ساعت کاری' }).click();
  await expect(page).toHaveURL(/\/panel\/account$/);
});

test('delivery settings: cash on delivery and ETA, no minimum order', async ({ page }) => {
  await signIn(page, '/panel/account');
  await page.getByRole('button', { name: /تنظیمات تحویل و پرداخت/ }).click();
  const cash = page.getByRole('switch', { name: 'پرداخت نقدی هنگام تحویل' });
  await expect(cash).toBeVisible();
  await expect(page.getByText(/حداقل سفارش|حداقل مبلغ/)).toHaveCount(0);
  await cash.click();
  await page.getByRole('button', { name: 'افزایش حداقل زمان' }).click();
  await page.getByRole('button', { name: 'ذخیره‌ی تنظیمات' }).click();
  await expect(page).toHaveURL(/\/panel\/account$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
