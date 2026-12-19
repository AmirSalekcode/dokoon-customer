import { expect, test, type Page } from '@playwright/test';
import { openCourier } from './helpers';

// KAN-106 (CP-22): one whole shift in a single session, end to end — sign in → online → an offer →
// accept → restaurant → pickup → customer → cash handover → summary → the trip in the history → offline.
// Each step also has its own spec (login, online, alert, delivery, history); registration, withdraw and
// document renewal are in registration.spec.ts, delivery.spec.ts and documents.spec.ts.
const top = (page: Page) => page.locator('main:not([hidden])');
const sw = (page: Page) => top(page).getByRole('switch');
const alert = (page: Page) => page.getByRole('alertdialog', { name: 'سفارش جدید برای شما' });
const tab = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'بخش‌های پیک' }).getByRole('button', { name });

test('a whole shift: online → offer → cash delivery → history → offline', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dkc-mock-offer-ms', '0'));
  await openCourier(page);

  await sw(page).click();
  await expect(sw(page)).toHaveAttribute('aria-checked', 'true');
  const cards = top(page).getByRole('button', { name: /کیلومتر/ });
  await expect(cards).toHaveCount(3);
  await cards.first().click();
  await expect(alert(page)).toBeVisible();
  await alert(page).getByRole('button', { name: 'قبول سفارش' }).click();
  await expect(top(page)).toHaveAttribute('data-screen', 'order');
  const rest = 'کبابی سنتی زاگرس';
  await expect(top(page)).toContainText(rest);

  await top(page).getByRole('button', { name: 'به رستوران رسیدم' }).click();
  const boxes = top(page).getByRole('checkbox');
  await expect(boxes.first()).toBeVisible();
  for (let i = 0; i < (await boxes.count()); i++) await boxes.nth(i).click();
  await top(page).getByRole('button', { name: 'سفارش را تحویل گرفتم' }).click();
  await top(page).getByRole('button', { name: 'به مشتری رسیدم' }).click();

  const done = top(page).getByRole('button', { name: 'سفارش تحویل شد' });
  await expect(done).toBeDisabled();
  await top(page)
    .getByRole('button', { name: /مبلغ دقیق/ })
    .click();
  await done.click();
  await expect(top(page).getByRole('heading', { name: /^سفارش تحویل شد،/ })).toBeVisible();
  await top(page).getByRole('button', { name: 'بازگشت به سفارش‌ها' }).click();
  await expect(top(page)).toHaveAttribute('data-screen', 'orders');

  // The trip is now the newest one in the history.
  await tab(page, 'درآمد').click();
  await top(page)
    .getByRole('button', { name: /تاریخچه‌ی سفارش‌ها/ })
    .click();
  await expect(top(page)).toHaveAttribute('data-screen', 'hist');
  const first = top(page).getByRole('list', { name: 'سفارش‌های تحویل‌شده' }).getByRole('listitem').first();
  await expect(first).toContainText(rest);

  // Free again → offline is allowed.
  await page.goBack();
  await expect(top(page)).toHaveAttribute('data-screen', 'earn');
  await tab(page, 'سفارش‌ها').click();
  await sw(page).click();
  await expect(sw(page)).toHaveAttribute('aria-checked', 'false');
});
