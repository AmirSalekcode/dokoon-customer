import { expect, test, type Page } from '@playwright/test';
import { openCourier } from './helpers';

// KAN-269 (D-212): courier support — tickets with reasons from data, direct call inside the order.
const ALWAYS_OPEN = {
  workingHours: {
    days: Array.from({ length: 7 }, (_, day) => ({ day, ranges: [{ from: '00:00', to: '24:00' }] })),
    timezone: 'Asia/Tehran',
    holidays: [],
  },
};
const top = (page: Page) => page.locator('main:not([hidden])');

test.beforeEach(async ({ page }) => {
  // The mock's «open now» follows the real Tehran clock: answer around the clock.
  await page.addInitScript((v) => localStorage.setItem('dkc-mock-support', JSON.stringify(v)), ALWAYS_OPEN);
});

test('open a ticket from the main menu: reason from data, then the thread', async ({ page }) => {
  await openCourier(page);
  await page.getByRole('button', { name: 'حساب' }).click();
  await page.getByRole('button', { name: /پشتیبانی/ }).click();
  await expect(top(page).getByRole('button', { name: 'نقدی که از مشتری گرفتم چه می‌شود؟' })).toBeVisible();
  await top(page)
    .getByRole('button', { name: /ثبت تیکت جدید/ })
    .click();
  await top(page).getByRole('radio', { name: 'درآمد و تسویه' }).click();
  await top(page).getByRole('textbox').fill('واریز هفته‌ی گذشته را نمی‌بینم');
  await top(page).getByRole('button', { name: 'ثبت تیکت' }).click();
  await expect(top(page)).toHaveAttribute('data-screen', 'ticket');
  await expect(top(page).getByText('واریز هفته‌ی گذشته را نمی‌بینم')).toBeVisible();
  await page.goBack();
  await expect(top(page)).toHaveAttribute('data-screen', 'support');
});
