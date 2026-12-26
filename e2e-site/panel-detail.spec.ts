import { expect, test, type Page } from '@playwright/test';
import { BRAND } from '../src/brand/index';

// KAN-162 (S8.4): one order as a page (deep link), its status steps, and the receipt print (D-97).
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    (window as unknown as { __printed: number }).__printed = 0;
    window.print = () => {
      (window as unknown as { __printed: number }).__printed += 1;
    };
  });
});

async function startShift(page: Page) {
  await page.getByRole('button', { name: 'شروع شیفت و فعال‌سازی صدا' }).click();
}

async function signIn(page: Page, after = '%2Fpanel') {
  await page.goto(`/login?after=${after}`);
  await page.getByRole('radio', { name: 'رستوران‌دار هستم' }).check();
  await page.getByLabel('شماره‌ی موبایل').fill('09130000001');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await page.getByLabel('کد تأیید').fill('1234');
  await expect(page).toHaveURL(/\/panel\/shift$/);
  await startShift(page);
  await expect(page).toHaveURL(/\/panel$/);
}

/** The first order being prepared, opened by its own URL (phones and wide screens alike). */
async function openFirstOrder(page: Page) {
  const id = await page.evaluate(async () => {
    const res = await fetch('/v1/r/orders?tab=prep', { credentials: 'include' });
    return ((await res.json()) as { items: { id: string }[] }).items[0].id;
  });
  await page.goto(`/panel/orders/${id}`);
  await expect(page).toHaveURL(/\/panel\/shift$/);
  await startShift(page);
  await expect(page).toHaveURL(new RegExp(`/panel/orders/${id}$`));
}

test('an order opens at its own URL, and that URL survives the shift page after a reload', async ({
  page,
}) => {
  await signIn(page);
  // A new page load needs the sound tap again; the order is where the owner lands afterwards.
  await openFirstOrder(page);
  await expect(page.getByRole('button', { name: 'چاپ رسید' })).toBeVisible();
  // Another order's step buttons come from the server state: a prepared order offers «آماده شد».
  await expect(page.getByRole('button', { name: /آماده/ }).first()).toBeVisible();
});

test('the receipt is the only thing the print preview shows', async ({ page }) => {
  await signIn(page);
  await openFirstOrder(page);
  await page.getByRole('button', { name: 'چاپ رسید' }).click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __printed: number }).__printed))
    .toBe(1);
  await page.emulateMedia({ media: 'print' });
  const receipt = page.getByTestId('receipt');
  await expect(receipt).toBeVisible();
  await expect(page.locator('#root')).toBeHidden();
  await expect(receipt).toContainText(BRAND.name);
});
