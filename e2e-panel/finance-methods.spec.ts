import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { openPanel, seedSession } from './helpers';
import { BRAND } from '../src/brand/index';

// KAN-271: the restaurant's finance block of an order of EACH delivery method × payment shows exactly the
// server numbers of contract/finance-examples.json (no client math). Settled orders sit in the history.
interface Row {
  id: string;
  label: string;
  grossTotal: number;
  commissionRate: number;
  commission: number;
  loghmechiCourierFee: number;
  cashReceivedByRestaurant: number;
  restaurantDue: number;
}
const rows = (JSON.parse(readFileSync('contract/finance-examples.json', 'utf8')) as { examples: Row[] })
  .examples;
const fa = (n: number) => new Intl.NumberFormat('fa-IR').format(n);
const digits = (n: number) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
const money = (n: number) => `${fa(n)} تومان`;
const minus = (n: number) => (n ? `− ${money(n)}` : money(0));

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dk-mock-neworder-ms', '0'));
  await seedSession(page);
});

async function openHistoryOrder(page: Page, no: string) {
  await openPanel(page);
  await page.getByRole('tab', { name: 'تاریخچه' }).click();
  await page.getByRole('group', { name: 'بازه‌ی تاریخچه' }).getByRole('button', { name: 'همه' }).click();
  const tile = page.getByTestId('order-tile').filter({ has: page.getByText(`#${no}`, { exact: true }) });
  const more = page.getByRole('button', { name: 'نمایش سفارش‌های قدیمی‌تر' });
  await expect(async () => {
    if (!(await tile.count()) && (await more.isVisible())) await more.scrollIntoViewIfNeeded();
    await expect(tile).toHaveCount(1, { timeout: 1000 });
  }).toPass();
  await tile.getByRole('button', { name: /^جزئیات سفارش/ }).click();
}

rows.forEach((row, i) => {
  test(`finance block = ${row.id} (${row.label})`, async ({ page }) => {
    await openHistoryOrder(page, digits(1330 - i));
    const fin = page.getByTestId('order-finance').locator('visible=true');
    await expect(fin).toBeVisible();
    const line = (label: string | RegExp) => fin.locator('div', { hasText: label }).last();
    await expect(line('جمع کل سفارش (با ارسال)')).toContainText(money(row.grossTotal));
    await expect(line(`کمیسیون ${BRAND.name} (${fa(row.commissionRate)}٪)`)).toContainText(
      minus(row.commission),
    );
    await expect(line(`هزینه‌ی پیک ${BRAND.name}`)).toContainText(minus(row.loghmechiCourierFee));
    await expect(line('نقدی که رستوران گرفته')).toContainText(minus(row.cashReceivedByRestaurant));
    const due =
      row.restaurantDue > 0
        ? `طلب شما از ${BRAND.name}`
        : row.restaurantDue < 0
          ? `بدهی شما به ${BRAND.name}`
          : 'تسویه‌شده';
    await expect(fin.getByText(due, { exact: true })).toBeVisible();
    await expect(fin).toContainText(money(Math.abs(row.restaurantDue)));
  });
});
