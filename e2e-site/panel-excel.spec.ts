import { BRAND } from '../src/brand/index';
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { readXlsx } from '../src/test/xlsxRead';

// KAN-170 (S10.4): the reports page downloads a real four-sheet .xlsx built from the server report.
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('the monthly report downloads as a valid workbook with numeric money cells', async ({ page }) => {
  await page.goto(`/login?after=${encodeURIComponent('/panel/reports')}`);
  await page.getByRole('radio', { name: 'رستوران‌دار هستم' }).check();
  await page.getByLabel('شماره‌ی موبایل').fill('09130000001');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await page.getByLabel('کد تأیید').fill('1234');
  await expect(page).toHaveURL(/\/panel\/reports$/);

  await page.getByLabel('دوره‌ی فایل اکسل').selectOption('month');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'دریافت اکسل گزارش' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(
    new RegExp(String.raw`^${BRAND.slug}-report-month-\d{4}-\d{2}-\d{2}\.xlsx$`),
  );

  const sheets = readXlsx(new Uint8Array(readFileSync((await file.path())!)));
  expect(sheets.map((s) => s.name)).toEqual(['خلاصه', 'تفکیک', 'پرفروش‌ها', 'سفارش‌ها']);
  const revenue = sheets[0].rows.find((r) => r[0].value === 'درآمد (تومان)')!;
  expect(revenue[1]).toMatchObject({ type: 'n', value: 128_400_000 });
  expect(sheets[2].rows[1][2].type).toBe('n');
  await expect(page.getByText('فایل اکسل گزارش دانلود شد')).toBeVisible();
});
