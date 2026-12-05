import { expect, test, type Page } from '@playwright/test';

// KAN-167 (S10.1): the owner's sales report — period in the URL, server numbers, chart table for screen readers.
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

const stage = (page: Page) => page.locator('[data-screen="reports"]:not([hidden])');

async function signInTo(page: Page, after: string) {
  await page.goto(`/login?after=${encodeURIComponent(after)}`);
  await page.getByRole('radio', { name: 'رستوران‌دار هستم' }).check();
  await page.getByLabel('شماره‌ی موبایل').fill('09130000001');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await page.getByLabel('کد تأیید').fill('1234');
}

test('a report link opens its period; switching the period moves the URL and survives a reload', async ({
  page,
}) => {
  await signInTo(page, '/panel/reports?period=week');
  await expect(page).toHaveURL(/\/panel\/reports\?period=week$/);
  await expect(stage(page).getByText('۳۱٬۲۰۰٬۰۰۰ تومان')).toBeVisible();
  await expect(stage(page).getByRole('tab', { name: 'این هفته' })).toHaveAttribute('aria-selected', 'true');
  await expect(stage(page).getByRole('table', { name: 'سفارش‌ها در روزهای این هفته' })).toBeAttached();
  await expect(
    page.getByRole('navigation', { name: 'بخش‌های پنل' }).getByRole('link', { name: 'گزارش‌ها' }),
  ).toHaveAttribute('aria-current', 'page');

  await stage(page).getByRole('tab', { name: 'این ماه' }).click();
  await expect(page).toHaveURL(/\/panel\/reports\?period=month$/);
  await expect(stage(page).getByText('۱۲۸٬۴۰۰٬۰۰۰ تومان')).toBeVisible();

  await page.reload();
  await expect(stage(page).getByText('۱۲۸٬۴۰۰٬۰۰۰ تومان')).toBeVisible();
  await expect(stage(page).getByRole('tab', { name: 'این ماه' })).toHaveAttribute('aria-selected', 'true');

  await stage(page).getByRole('tab', { name: 'امروز' }).click();
  await expect(page).toHaveURL(/\/panel\/reports$/);
  await expect(stage(page).getByText('۴٬۸۵۰٬۰۰۰ تومان')).toBeVisible();
  await expect(stage(page).getByText('۱. چلوکباب کوبیده')).toBeVisible();
});
