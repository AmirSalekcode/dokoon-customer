import { expect, test, type Page } from '@playwright/test';
import { openPanel, seedSession } from './helpers';
import { BRAND } from '../src/brand/index';

// KAN-261: «روش ارسال» — own courier ↔ Dokoon courier with the «new orders only» confirmation,
// limits from the server, and the prompt of a restaurant without a method (390 and 1024 wide).
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dk-mock-neworder-ms', '0'));
  await seedSession(page);
});

const visible = (page: Page) => page.locator('main:not([hidden])');
const nav = (page: Page) => page.getByRole('navigation', { name: 'بخش‌های رستوران' });

async function openDelivery(page: Page) {
  await openPanel(page);
  await nav(page).getByRole('button', { name: 'حساب' }).click();
  await visible(page)
    .getByRole('button', { name: /تنظیمات تحویل و پرداخت/ })
    .click();
  await expect(visible(page).getByRole('radiogroup', { name: 'روش ارسال' })).toBeVisible();
}

async function saveConfirmed(page: Page, back = 'account') {
  await visible(page).getByRole('button', { name: 'ذخیره‌ی تنظیمات' }).click();
  const dialog = page.getByRole('alertdialog', { name: 'روش ارسال تغییر کند؟' });
  await expect(dialog).toContainText('این تغییر فقط روی سفارش‌های جدید اعمال می‌شود.');
  await dialog.getByRole('button', { name: 'ذخیره' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'تنظیمات ذخیره شد' })).toBeVisible();
  // Back returns to the exact previous screen.
  await expect(visible(page)).toHaveAttribute('data-screen', back);
}

test('Dokoon courier → own courier (fee + radius) → back to Dokoon courier', async ({ page }) => {
  await openDelivery(page);
  const v = visible(page);
  await expect(v.getByRole('radio', { name: new RegExp(`پیک ${BRAND.name}`) })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(v.getByLabel('هزینه‌ی ارسال')).toHaveCount(0);

  await v.getByRole('radio', { name: /پیک رستوران/ }).click();
  await expect(v.getByText('حداکثر ۱۰ کیلومتر از محل رستوران')).toBeVisible();
  await expect(v.getByRole('button', { name: 'ذخیره‌ی تنظیمات' })).toBeDisabled();
  await v.getByLabel('هزینه‌ی ارسال').fill('150000');
  await expect(v.getByRole('alert')).toHaveText('حداکثر ۱۰۰٬۰۰۰ تومان');
  await v.getByLabel('هزینه‌ی ارسال').fill('25000');
  await v.getByLabel('شعاع ارسال').fill('4');
  await saveConfirmed(page);

  await visible(page)
    .getByRole('button', { name: /تنظیمات تحویل و پرداخت/ })
    .click();
  await expect(visible(page).getByRole('radio', { name: /پیک رستوران/ })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(visible(page).getByLabel('هزینه‌ی ارسال')).toHaveValue('۲۵۰۰۰');
  await expect(visible(page).getByLabel('شعاع ارسال')).toHaveValue('۴');

  await visible(page)
    .getByRole('radio', { name: new RegExp(`پیک ${BRAND.name}`) })
    .click();
  await saveConfirmed(page);
  await visible(page)
    .getByRole('button', { name: /تنظیمات تحویل و پرداخت/ })
    .click();
  await expect(visible(page).getByRole('radio', { name: new RegExp(`پیک ${BRAND.name}`) })).toHaveAttribute(
    'aria-checked',
    'true',
  );
});

test('a restaurant without a method sees the prompt in orders and chooses one', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dk-mock-provider', 'none'));
  await openPanel(page);
  const prompt = visible(page).getByRole('status', { name: 'روش ارسال را انتخاب کنید' });
  await expect(prompt).toContainText('فقط مراجعهٔ حضوری');
  await prompt.getByRole('button', { name: 'انتخاب روش ارسال' }).click();
  await expect(visible(page)).toHaveAttribute('data-screen', 'delivery');
  await visible(page)
    .getByRole('radio', { name: new RegExp(`پیک ${BRAND.name}`) })
    .click();
  await saveConfirmed(page, 'orders');
  await expect(visible(page).getByRole('status', { name: 'روش ارسال را انتخاب کنید' })).toHaveCount(0);
});

test.describe('tablet 1024', () => {
  test.use({ viewport: { width: 1024, height: 768 } });
  test('the two cards and the two fields sit side by side, no horizontal scroll', async ({ page }) => {
    await openDelivery(page);
    const v = visible(page);
    await v.getByRole('radio', { name: /پیک رستوران/ }).click();
    // Side by side: different columns, overlapping rows (each card centres its content).
    const a = await v.getByRole('radio', { name: /پیک رستوران/ }).boundingBox();
    const b = await v.getByRole('radio', { name: new RegExp(`پیک ${BRAND.name}`) }).boundingBox();
    expect(a && b && Math.abs(a.x - b.x) > a.width / 2 && a.y < b.y + b.height && b.y < a.y + a.height).toBe(
      true,
    );
    const f = await v.getByLabel('هزینه‌ی ارسال').boundingBox();
    const k = await v.getByLabel('شعاع ارسال').boundingBox();
    expect(f && k && Math.abs(f.y - k.y) < 2).toBe(true);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe('phone 390', () => {
  test('the cards stack in one column', async ({ page }) => {
    await openDelivery(page);
    const v = visible(page);
    const a = await v.getByRole('radio', { name: /پیک رستوران/ }).boundingBox();
    const b = await v.getByRole('radio', { name: new RegExp(`پیک ${BRAND.name}`) }).boundingBox();
    expect(a && b && b.y > a.y + a.height - 1).toBe(true);
  });
});
