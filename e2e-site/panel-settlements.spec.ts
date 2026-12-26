import { expect, test, type Page } from '@playwright/test';
import { BRAND } from '../src/brand/index';

// KAN-168 (S10.2): settlements — list in view at its URL, detail page, read-only commission, sample cash label.
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

async function signInTo(page: Page, after: string) {
  await page.goto(`/login?after=${encodeURIComponent(after)}`);
  await page.getByRole('radio', { name: 'رستوران‌دار هستم' }).check();
  await page.getByLabel('شماره‌ی موبایل').fill('09130000001');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await page.getByLabel('کد تأیید').fill('1234');
}

test('the settlements URL shows the list; a settlement opens at its own URL and back returns', async ({
  page,
}) => {
  await signInTo(page, '/panel/settlements');
  await expect(page).toHaveURL(/\/panel\/settlements$/);
  await expect(page.getByRole('heading', { name: 'تسویه‌حساب‌ها' })).toBeInViewport();
  const row = page.getByRole('button', { name: /هفته‌ی ۴ آبان/ });
  await expect(row).toContainText('کمیسیون ۱۲٪');
  await expect(page.getByText(/اعداد تسویه در این نسخه نمونه‌اند/)).toBeVisible();

  await row.click();
  await expect(page).toHaveURL(/\/panel\/settlements\/s2$/);
  const detail = page.locator('[data-screen="settle"]:not([hidden])');
  await expect(detail.getByText(`کمیسیون ${BRAND.name} (۱۲٪)`)).toBeVisible();
  await expect(detail.getByText('فروش نقدی · نمونه')).toBeVisible();
  await expect(detail.getByRole('textbox')).toHaveCount(0);
  await expect(detail.getByRole('spinbutton')).toHaveCount(0);

  await page.goBack();
  await expect(page).toHaveURL(/\/panel\/settlements$/);
});
