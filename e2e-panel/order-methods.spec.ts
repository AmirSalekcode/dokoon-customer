import { expect, test, type Page } from '@playwright/test';
import { openPanel, seedSession } from './helpers';

// KAN-262: the three delivery methods on restaurant orders — label, server-driven buttons, phone reveal.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('dk-mock-neworder-ms', '0');
    window.print = () => {};
  });
  await seedSession(page);
});

const tab = (page: Page, name: RegExp) => page.getByRole('tab', { name });
const tile = (page: Page, no: string) =>
  page.getByTestId('order-tile').filter({ has: page.getByText(no, { exact: true }) });
const detail = (page: Page) => page.getByTestId('order-detail').locator('visible=true');

test('own courier: «ارسال شد» → «تحویل داده شد», full phone only while active', async ({ page }) => {
  await openPanel(page);
  await tab(page, /^در حال آماده‌سازی/).click();
  const t = tile(page, '#۱۲۴۹');
  await expect(t.getByText('پیک رستوران')).toBeVisible();
  await t.getByRole('button', { name: /^جزئیات سفارش/ }).click();

  const d = detail(page);
  await expect(d.getByText('۰۹۱۳۱۲۳۴۴۱۰')).toBeVisible();
  await expect(d.getByRole('link', { name: /تماس با مشتری/ })).toHaveAttribute('href', 'tel:09131234410');
  await expect(d.getByRole('button', { name: 'سفارش آماده است' })).toHaveCount(0);
  // KAN-271: routing to the customer's address for the restaurant's own courier.
  await expect(d.getByRole('button', { name: 'مسیریابی با نشان' })).toBeVisible();
  await expect(d.getByRole('button', { name: 'مسیریابی با بلد' })).toBeVisible();

  await d.getByRole('button', { name: 'ارسال شد' }).click();
  await expect(d.getByRole('button', { name: 'تحویل داده شد' })).toBeVisible();
  await d.getByRole('button', { name: 'تحویل داده شد' }).click();
  await expect(d.getByText('تحویل شد', { exact: true }).first()).toBeVisible();
  await expect(d.getByRole('link', { name: /تماس با مشتری/ })).toHaveCount(0);
  await expect(d.getByText('۰۹۱۳۱۲۳۴۴۱۰')).toHaveCount(0);
  await expect(d.getByText(/•••/)).toBeVisible();
  await expect(d.getByRole('button', { name: /مسیریابی/ })).toHaveCount(0);
});

test('pickup: accept → «آمادهٔ تحویل» → «تحویل مشتری شد», no phone link', async ({ page }) => {
  await openPanel(page);
  const t = tile(page, '#۱۲۵۱');
  await expect(t.getByText('مراجعهٔ حضوری')).toBeVisible();
  await t.getByRole('button', { name: /^جزئیات سفارش/ }).click();
  const d = detail(page);
  await expect(d.getByRole('link', { name: /تماس با مشتری/ })).toHaveCount(0);

  await d.getByRole('button', { name: 'پذیرش سفارش' }).click();
  const sheet = page.getByRole('dialog', { name: 'زمان آماده‌سازی' });
  await sheet.getByRole('button', { name: /^۱۵/ }).click();
  await sheet.getByRole('button', { name: 'تأیید و پذیرش سفارش' }).click();
  await d.getByRole('button', { name: 'آمادهٔ تحویل' }).click();
  await expect(d.getByRole('button', { name: 'تحویل مشتری شد' })).toBeVisible();
  await expect(d.getByRole('button', { name: /ارسال شد|تحویل به پیک/ })).toHaveCount(0);
  await d.getByRole('button', { name: 'تحویل مشتری شد' }).click();
  await expect(d.getByText('تحویل مشتری شد', { exact: true }).first()).toBeVisible();
});

test('tablet: the side panel shows the method and the card button of a ready pickup order', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await openPanel(page);
  await tab(page, /^آماده \/ در مسیر/).click();
  const t = tile(page, '#۱۲۵۲');
  await expect(t.getByRole('button', { name: 'تحویل مشتری شد' })).toBeVisible();
  await t.getByRole('button', { name: /^جزئیات سفارش/ }).click();
  const side = page.getByRole('region', { name: 'جزئیات سفارش' });
  await expect(side.getByText('مراجعهٔ حضوری').first()).toBeVisible();
  await side.getByRole('button', { name: 'تحویل مشتری شد' }).click();
  await expect(tile(page, '#۱۲۵۲')).toHaveCount(0);
});
