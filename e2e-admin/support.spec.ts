import { expect, test } from '@playwright/test';

// KAN-234: open a ticket from the shared inbox, read the order panel, reply.
test.beforeEach(async ({ context }) => {
  await context.addCookies([{ name: 'dk_mock_admin', value: 'a1', url: 'http://127.0.0.1' }]);
});

test('tickets: filter by role, open one, reply', async ({ page }) => {
  await page.goto('/tickets');
  await page.getByLabel('نقش').selectOption('CUSTOMER');
  await page.getByRole('button', { name: 'باز کردن تیکت T-101' }).click();
  await expect(page.getByRole('complementary', { name: 'سفارش مرتبط' })).toContainText('پیک رستوران');
  await page.getByLabel('پاسخ به کاربر').fill('بررسی شد؛ مبلغ برمی‌گردد.');
  await page.getByRole('button', { name: 'ارسال پاسخ' }).click();
  await expect(page.getByRole('list', { name: 'گفتگو' })).toContainText('بررسی شد؛ مبلغ برمی‌گردد.');
  await expect(page.getByText('پاسخ داده شد').first()).toBeVisible();
});
