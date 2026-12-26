import { expect, test, type Page } from '@playwright/test';
import { openPanel, seedSession } from './helpers';
import { BRAND } from '../src/brand/index';

// KAN-279 (D-248, D-249): the restaurant side of «پیدا نشدن پیک»: rescue an own-courier order with a Dokoon
// courier (the server's difference is shown, never computed) and the same-day «پیک خودم در دسترس نیست» switch.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('dk-mock-neworder-ms', '0');
    window.print = () => {};
  });
  await seedSession(page);
});

const tab = (page: Page, name: RegExp) => page.getByRole('tab', { name });
const nav = (page: Page) => page.getByRole('navigation', { name: 'بخش‌های رستوران' });
const visible = (page: Page) => page.locator('main:not([hidden])');
const detail = (page: Page) => page.getByTestId('order-detail').locator('visible=true');

test('(4) rescue: warning shows the server difference, then the order is a Dokoon-courier order with the finance row', async ({
  page,
}) => {
  await openPanel(page);
  await tab(page, /^در حال آماده‌سازی/).click();
  await page
    .getByTestId('order-tile')
    .filter({ has: page.getByText('#۱۲۴۹', { exact: true }) })
    .getByRole('button', { name: /^جزئیات سفارش/ })
    .click();
  const d = detail(page);
  await expect(d.getByText('پیک رستوران', { exact: true })).toBeVisible();
  await d.getByRole('button', { name: `درخواست پیک ${BRAND.name}` }).click();

  const dlg = page.getByRole('alertdialog', { name: `پیک ${BRAND.name} درخواست شود؟` });
  await expect(dlg).toContainText(
    `مابه‌التفاوت هزینه‌ی پیک ${BRAND.name} (۱۵٬۰۰۰ تومان) از تسویه‌ی بعدی شما کم می‌شود`,
  );
  // Cancelling sends nothing.
  await dlg.getByRole('button', { name: 'انصراف' }).click();
  await expect(d.getByRole('button', { name: `درخواست پیک ${BRAND.name}` })).toBeVisible();

  await d.getByRole('button', { name: `درخواست پیک ${BRAND.name}` }).click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: /می‌پذیرم/ })
    .click();
  await expect(
    page.getByRole('status').filter({ hasText: `پیک ${BRAND.name} برای این سفارش درخواست شد` }),
  ).toBeVisible();
  await expect(d.getByText(`پیک ${BRAND.name}`, { exact: true }).first()).toBeVisible();
  await expect(d.getByText(/پیک شما در دسترس نبود/)).toBeVisible();
  await expect(d.getByRole('button', { name: `درخواست پیک ${BRAND.name}` })).toHaveCount(0);
  const fin = d.getByTestId('order-finance');
  await expect(fin.getByText(`مابه‌التفاوت پیک ${BRAND.name}`)).toBeVisible();
  await expect(fin.getByText('− ۱۵٬۰۰۰ تومان')).toBeVisible();
});

async function useOwnCourier(page: Page) {
  await nav(page).getByRole('button', { name: 'حساب' }).click();
  await visible(page)
    .getByRole('button', { name: /تنظیمات تحویل و پرداخت/ })
    .click();
  const v = visible(page);
  await v.getByRole('radio', { name: /پیک رستوران/ }).click();
  await v.getByLabel('هزینه‌ی ارسال').fill('25000');
  await v.getByLabel('شعاع ارسال').fill('4');
  await v.getByRole('button', { name: 'ذخیره‌ی تنظیمات' }).click();
  await page
    .getByRole('alertdialog', { name: 'روش ارسال تغییر کند؟' })
    .getByRole('button', { name: 'ذخیره' })
    .click();
  await expect(visible(page)).toHaveAttribute('data-screen', 'account');
  await nav(page).getByRole('button', { name: 'سفارش‌ها' }).click();
}

test('(5) the same-day switch: asks first, shows until when, and a new order comes with a Dokoon courier', async ({
  page,
}) => {
  await openPanel(page);
  const header = page.getByRole('banner');
  // A restaurant that uses the Dokoon courier has no such switch.
  await expect(header.getByRole('switch', { name: 'پیک خودم امروز در دسترس نیست' })).toHaveCount(0);
  await useOwnCourier(page);

  const sw = header.getByRole('switch', { name: 'پیک خودم امروز در دسترس نیست' });
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await sw.click();
  const dlg = page.getByRole('alertdialog', { name: 'پیک شما امروز در دسترس نیست؟' });
  await expect(dlg).toContainText(`سفارش‌های جدید با پیک ${BRAND.name} ارسال می‌شوند`);
  await dlg.getByRole('button', { name: 'بله، در دسترس نیست' }).click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await expect(sw).toContainText('تا ساعت');

  // A new order is placed with the Dokoon courier now.
  await page.evaluate(() => {
    const m = (
      window as unknown as {
        __dkPanelMocks: { stream: { emit: (e: unknown) => void }; addOrder: () => unknown };
      }
    ).__dkPanelMocks;
    m.stream.emit({ event: 'order.created', data: m.addOrder() });
  });
  await expect(page.getByRole('alertdialog').getByText(`پیک ${BRAND.name}`, { exact: true })).toBeVisible();
  await page.getByRole('alertdialog').getByRole('button', { name: 'قطع صدا' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'رد سفارش' }).click();
  await page.getByRole('radiogroup', { name: 'دلیل رد سفارش' }).getByRole('radio').first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'رد سفارش' }).click();

  // Turning it off again needs no confirmation.
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'false');
});
