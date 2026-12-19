import { expect, test, type Page } from '@playwright/test';
import { openCourier } from './helpers';

// KAN-96 (CP-12): accepted order → to the restaurant (map links) → pickup (tick every dish) → customer leg;
// withdraw before pickup.
const top = (page: Page) => page.locator('main:not([hidden])');
const cards = (page: Page) => top(page).getByRole('button', { name: /کیلومتر/ });
const alert = (page: Page) => page.getByRole('alertdialog', { name: 'سفارش جدید برای شما' });

async function acceptFirst(page: Page) {
  await page.addInitScript(() => localStorage.setItem('dkc-mock-offer-ms', '0'));
  await openCourier(page);
  await top(page).getByRole('switch').click();
  await expect(cards(page)).toHaveCount(3);
  await cards(page).first().click();
  await alert(page).getByRole('button', { name: 'قبول سفارش' }).click();
  await expect(top(page)).toHaveAttribute('data-screen', 'order');
}

test('to the restaurant → pickup → on to the customer', async ({ page }) => {
  await acceptFirst(page);
  await expect(top(page).getByRole('heading', { name: /سفارش #/ })).toBeVisible();
  await expect(top(page)).toContainText('کبابی سنتی زاگرس');
  await expect(top(page)).toContainText('۰٫۸ کیلومتر');
  // The customer is not shown before pickup.
  await expect(top(page)).not.toContainText('زهرا نوری');

  // Map links open in a new tab (captured, not followed).
  await page.evaluate(() => {
    (window as unknown as { __opened: string[] }).__opened = [];
    window.open = (u?: string | URL) => {
      (window as unknown as { __opened: string[] }).__opened.push(String(u));
      return null;
    };
  });
  await top(page).getByRole('button', { name: /بلد/ }).click();
  expect(await page.evaluate(() => (window as unknown as { __opened: string[] }).__opened)).toHaveLength(1);

  const arrived = top(page).getByRole('button', { name: 'به رستوران رسیدم' });
  expect((await arrived.boundingBox())!.height).toBeGreaterThanOrEqual(56);
  await arrived.click();
  const picked = top(page).getByRole('button', { name: 'سفارش را تحویل گرفتم' });
  await expect(picked).toBeDisabled();
  const boxes = top(page).getByRole('checkbox');
  const n = await boxes.count();
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) await boxes.nth(i).click();
  await expect(picked).toBeEnabled();
  await picked.click();
  await expect(top(page).getByRole('button', { name: 'به مشتری رسیدم' })).toBeVisible();
  await expect(top(page).getByRole('button', { name: 'انصراف از سفارش' })).toHaveCount(0);

  // Back to the tab: the banner shows the new step.
  await page.goBack();
  await expect(top(page).getByRole('button', { name: /سفارش در جریان/ })).toContainText('در راه مشتری');
});

test('report a problem at pickup; withdraw before pickup returns to the offers', async ({ page }) => {
  await acceptFirst(page);
  await top(page).getByRole('button', { name: 'به رستوران رسیدم' }).click();
  await top(page).getByRole('button', { name: 'مشکل در سفارش دارم' }).click();
  await page.getByRole('radio', { name: 'بسته‌بندی آسیب دیده' }).click();
  await page.getByRole('button', { name: 'ثبت مشکل' }).click();
  await expect(page.getByText('مشکل ثبت شد')).toBeVisible();

  await top(page).getByRole('button', { name: 'انصراف از سفارش' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('radio', { name: 'مسیر بسته است' }).click();
  await sheet.getByRole('button', { name: 'انصراف از سفارش' }).click();
  await expect(top(page)).toHaveAttribute('data-screen', 'orders');
  await expect(page.getByText('از سفارش انصراف دادید')).toBeVisible();
  await expect(top(page).getByRole('button', { name: /سفارش در جریان/ })).toHaveCount(0);
  await expect(top(page).getByRole('switch')).toHaveAttribute('aria-checked', 'true');
});

// KAN-97 (CP-13): customer → handover → summary.
async function toHandover(page: Page) {
  await acceptFirst(page);
  await top(page).getByRole('button', { name: 'به رستوران رسیدم' }).click();
  const boxes = top(page).getByRole('checkbox');
  await expect(boxes.first()).toBeVisible();
  for (let i = 0; i < (await boxes.count()); i++) await boxes.nth(i).click();
  await top(page).getByRole('button', { name: 'سفارش را تحویل گرفتم' }).click();
  // The customer appears only now.
  await expect(top(page)).toContainText('زهرا نوری');
  await top(page).getByRole('button', { name: 'به مشتری رسیدم' }).click();
  await expect(top(page).getByRole('button', { name: 'سفارش تحویل شد' })).toBeDisabled();
}

test('cash delivery, exact amount → summary, back to the offers, customer gone', async ({ page }) => {
  await toHandover(page);
  await top(page)
    .getByRole('button', { name: /مبلغ دقیق/ })
    .click();
  await top(page).getByRole('button', { name: 'سفارش تحویل شد' }).click();
  await expect(top(page).getByRole('heading', { name: /^سفارش تحویل شد،/ })).toBeVisible();
  await expect(top(page)).not.toContainText('مغایرت');
  await expect(page.locator('body')).not.toContainText('زهرا نوری');
  await top(page).getByRole('button', { name: 'بازگشت به سفارش‌ها' }).click();
  await expect(top(page)).toHaveAttribute('data-screen', 'orders');
  await expect(top(page).getByRole('button', { name: /سفارش در جریان/ })).toHaveCount(0);
  // Free again: the courier can go offline now.
  await top(page).getByRole('switch').click();
  await expect(top(page).getByRole('switch')).toHaveAttribute('aria-checked', 'false');
});

test('cash delivery with a different amount: warning, delivered, mismatch in the summary', async ({
  page,
}) => {
  await toHandover(page);
  await top(page).getByRole('textbox').fill('۴۰۰۰۰۰');
  await expect(top(page)).toContainText('فرق دارد');
  await top(page).getByRole('button', { name: 'سفارش تحویل شد' }).click();
  await expect(top(page).getByRole('heading', { name: /^سفارش تحویل شد،/ })).toBeVisible();
  await expect(top(page)).toContainText('گزارش شد');
});

test('customer unreachable: reported, the order stays open', async ({ page }) => {
  await acceptFirst(page);
  await top(page).getByRole('button', { name: 'به رستوران رسیدم' }).click();
  const boxes = top(page).getByRole('checkbox');
  await expect(boxes.first()).toBeVisible();
  for (let i = 0; i < (await boxes.count()); i++) await boxes.nth(i).click();
  await top(page).getByRole('button', { name: 'سفارش را تحویل گرفتم' }).click();
  await top(page).getByRole('button', { name: 'مشتری در دسترس نیست' }).click();
  await page.getByRole('button', { name: 'گزارش به مدیر شهر' }).click();
  await expect(top(page)).toContainText('گزارش برای مدیر شهر ارسال شد');
  await expect(top(page).getByRole('button', { name: 'به مشتری رسیدم' })).toBeEnabled();
});

// KAN-265 (D-222): the direct support call follows the server's urgentCallUntil — still there right after
// delivery (activeOrderGraceMinutes), gone when the admin sets the grace to 0; the ticket button stays.
const ALWAYS_OPEN = {
  workingHours: {
    days: Array.from({ length: 7 }, (_, day) => ({ day, ranges: [{ from: '00:00', to: '24:00' }] })),
    timezone: 'Asia/Tehran',
    holidays: [],
  },
};
async function deliverCash(page: Page, grace: number) {
  await page.addInitScript((v) => localStorage.setItem('dkc-mock-support', JSON.stringify(v)), {
    ...ALWAYS_OPEN,
    activeOrderGraceMinutes: grace,
  });
  await toHandover(page);
  await top(page)
    .getByRole('button', { name: /مبلغ دقیق/ })
    .click();
  await top(page).getByRole('button', { name: 'سفارش تحویل شد' }).click();
  await expect(top(page).getByRole('heading', { name: /^سفارش تحویل شد،/ })).toBeVisible();
}

test('after delivery the urgent call stays for the grace, with the ticket button', async ({ page }) => {
  await deliverCash(page, 15);
  const card = top(page).getByRole('region', { name: 'سفارش جاری' });
  await expect(card.getByText('تماس فوری').first()).toBeVisible();
  await expect(card.getByRole('button', { name: 'مشکل این سفارش' })).toBeVisible();
});

test('grace 0 from the admin: no urgent call after delivery, the ticket stays', async ({ page }) => {
  await deliverCash(page, 0);
  const card = top(page).getByRole('region', { name: 'سفارش جاری' });
  await expect(card.getByRole('button', { name: 'مشکل این سفارش' })).toBeVisible();
  await expect(card.getByText('تماس فوری')).toHaveCount(0);
});
