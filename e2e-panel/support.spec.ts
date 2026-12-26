import { expect, test, type Page } from '@playwright/test';
import { openPanel, seedSession } from './helpers';
import { BRAND } from '../src/brand/index';

// KAN-70: support message, Sheba change request, notifications, restaurant info.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dk-mock-neworder-ms', '0'));
  await seedSession(page);
});

const visible = (page: Page) => page.locator('main:not([hidden])');
const nav = (page: Page) => page.getByRole('navigation', { name: 'بخش‌های رستوران' });

async function openAccount(page: Page) {
  await openPanel(page);
  await nav(page).getByRole('button', { name: 'حساب' }).click();
  await expect(visible(page).getByRole('heading', { level: 2, name: 'کبابی سنتی زاگرس' })).toBeVisible();
}

// The mock's «open now» follows the real Tehran clock: answer around the clock so the run does not depend on it.
const ALWAYS_OPEN = {
  workingHours: {
    days: Array.from({ length: 7 }, (_, day) => ({ day, ranges: [{ from: '00:00', to: '24:00' }] })),
    timezone: 'Asia/Tehran',
    holidays: [],
  },
};

// KAN-269 (D-212): tickets with reasons from data replace the one-way message form.
test('open a ticket from help: reason from data, then the ticket thread', async ({ page }) => {
  await page.addInitScript((v) => localStorage.setItem('dk-mock-support', JSON.stringify(v)), ALWAYS_OPEN);
  await openAccount(page);
  await visible(page)
    .getByRole('button', { name: /راهنما و پشتیبانی/ })
    .click();
  await expect(
    visible(page).getByRole('button', { name: `کمیسیون ${BRAND.name} چطور حساب می‌شود؟` }),
  ).toBeVisible();
  await visible(page)
    .getByRole('button', { name: /ثبت تیکت جدید/ })
    .click();
  const v = visible(page);
  await v.getByRole('radio', { name: 'منو و غذاها' }).click();
  await v.getByRole('textbox').fill('غذای تازه در منو ذخیره نمی‌شود');
  await v.getByRole('button', { name: 'ثبت تیکت' }).click();
  await expect(visible(page)).toHaveAttribute('data-screen', 'ticket');
  await expect(visible(page).getByText('غذای تازه در منو ذخیره نمی‌شود')).toBeVisible();
  await page.goBack();
  await expect(visible(page)).toHaveAttribute('data-screen', 'help');
});

test('a ticket from an order carries the order and uses the priority line', async ({ page }) => {
  await page.addInitScript((v) => localStorage.setItem('dk-mock-support', JSON.stringify(v)), ALWAYS_OPEN);
  await openPanel(page);
  await page.getByRole('tab', { name: /^جدید/ }).click();
  await page
    .getByRole('button', { name: /^جزئیات سفارش/ })
    .first()
    .click();
  const card = visible(page).getByRole('region', { name: 'سفارش جاری' });
  await expect(card.getByRole('link', { name: 'تماس فوری' })).toHaveAttribute('href', 'tel:03153000001');
  await card.getByRole('button', { name: 'مشکل این سفارش' }).click();
  await expect(visible(page).getByText(/این تیکت برای سفارش/)).toBeVisible();
  await visible(page).getByRole('radio', { name: 'مشکل یک سفارش' }).click();
  await visible(page).getByRole('textbox').fill('مشتری آدرس را اشتباه داده بود');
  await visible(page).getByRole('button', { name: 'ثبت تیکت' }).click();
  await expect(visible(page)).toHaveAttribute('data-screen', 'ticket');
  await expect(visible(page).getByText(/سفارش/).first()).toBeVisible();
});

test('request a Sheba change with a fresh SMS code', async ({ page }) => {
  await openAccount(page);
  await visible(page)
    .getByRole('button', { name: /اطلاعات رستوران/ })
    .click();
  await visible(page).getByRole('button', { name: 'درخواست تغییر شبا' }).click();
  const v = visible(page);
  await v.getByLabel('شماره‌ی شبای تازه').fill('IR062960000000100324200001');
  await v.getByLabel('شماره‌ی موبایل مدیر').fill('09131234567');
  await v.getByRole('button', { name: 'ارسال کد تأیید' }).click();
  await v.getByLabel('کد تأیید پیامکی').fill('1234');
  await v.getByRole('button', { name: 'ثبت درخواست تغییر شبا' }).click();
  await expect(visible(page)).toHaveAttribute('data-screen', 'info');
  await expect(visible(page).getByRole('button', { name: 'تغییر شبا در حال بررسی است' })).toBeDisabled();
  await expect(visible(page).getByText(new RegExp(`در حال بررسی ${BRAND.name} است`))).toBeVisible();
});

test('notifications: read all; Android back returns to the account', async ({ page }) => {
  await openAccount(page);
  await visible(page)
    .getByRole('button', { name: /اعلان‌ها.*۲ پیام خوانده‌نشده/ })
    .click();
  await visible(page).getByRole('button', { name: 'خواندن همه' }).click();
  await expect(visible(page).getByRole('button', { name: 'خواندن همه' })).toHaveCount(0);
  await page.goBack();
  await expect(visible(page)).toHaveAttribute('data-screen', 'account');
  await expect(visible(page).getByRole('button', { name: /اعلان‌ها/ })).toContainText(
    `پیام‌های ${BRAND.name} برای رستوران`,
  );
});
