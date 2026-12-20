import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// KAN-156 (S7.2): orders in two tabs (tab in the URL), rating a past order once.
const axeSource = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // The mock advances a placed order one step every 150 ms, so it is delivered within a second.
  await page.addInitScript(() => localStorage.setItem('dk-mock-step-ms', '150'));
});

/** Places a cash order through the real flow and returns the URL of its track page. */
async function placeCashOrder(page: Page) {
  await page.goto('/r/naghsh?food=n1');
  const sheet = page.getByRole('dialog');
  for (const group of await sheet.getByRole('radiogroup').all()) {
    await group.getByRole('radio').first().click();
  }
  await sheet.getByRole('button', { name: /افزودن به سبد/ }).click();
  await expect(sheet).toBeHidden();
  await page.goto('/cart');
  await page.getByRole('button', { name: /ادامه و تکمیل سفارش/ }).click();
  await page.getByLabel('شماره‌ی موبایل').fill('09131234567');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await page.getByLabel('کد تأیید').fill('1234');
  await expect(page).toHaveURL(/\/checkout$/);
  await page.getByRole('button', { name: 'افزودن آدرس' }).click();
  await page.getByLabel('آدرس کامل').fill('خیابان امام، کوچه‌ی ۱۲');
  await page.getByLabel('نام گیرنده').fill('امیر');
  await page.getByLabel('موبایل گیرنده').fill('09131234567');
  await page.getByRole('button', { name: 'ذخیره‌ی آدرس' }).click();
  await expect(page).toHaveURL(/\/checkout$/);
  await expect(page.getByText(/ارسال حدود/)).toBeVisible();
  await page.getByRole('radio', { name: /پرداخت نقدی به پیک/ }).click();
  await page.getByRole('button', { name: /^ثبت سفارش(?! و پرداخت)/ }).click();
  await expect(page).toHaveURL(/\/orders\/[^/]+\/paid$/);
  await page.getByRole('button', { name: 'پیگیری سفارش' }).click();
  await expect(page).toHaveURL(/\/orders\/[^/]+$/);
  return page.url();
}

async function axe(page: Page, off: string[] = []) {
  await page.evaluate(axeSource);
  return page.evaluate(
    async (rules) => {
      type Axe = {
        run: (
          el: Document,
          o: object,
        ) => Promise<{ violations: { id: string; nodes: { html: string }[] }[] }>;
      };
      const result = await (window as unknown as { axe: Axe }).axe.run(document, { rules });
      return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`);
    },
    Object.fromEntries(off.map((id) => [id, { enabled: false }])),
  );
}

const ORDER_CARD_LIMITS = ['nested-interactive', 'label-content-name-mismatch', 'color-contrast'];

const noOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('rate a past order once; the tab lives in the URL', async ({ page }) => {
  await placeCashOrder(page);
  await page.goto('/orders');
  await expect(page.getByRole('button', { name: /^فعال/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'گذشته' }).click();
  await expect(page).toHaveURL(/\/orders\?tab=past$/);
  const card = page
    .getByRole('listitem')
    .filter({ has: page.getByRole('button', { name: 'امتیاز به سفارش' }) });
  // The mock delivers the new order after a few 150 ms stages (5–6 since D-208); the list is fetched
  // once, so reload until the delivered order is rateable instead of racing the clock.
  await expect(async () => {
    await page.reload();
    await expect(card.first()).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  expect(await noOverflow(page)).toBeLessThanOrEqual(0);
  // Known limits of the shared OrderCard and Badge (docs/site-components.md).
  expect(await axe(page, ORDER_CARD_LIMITS)).toEqual([]);
  const before = await card.count();

  await card.first().getByRole('button', { name: 'امتیاز به سفارش' }).click();
  await expect(page).toHaveURL(/\/orders\/[^/]+\/rate$/);
  await page
    .getByRole('radiogroup', { name: 'امتیاز به رستوران' })
    .getByRole('radio', { name: '۵ ستاره' })
    .click();
  await page.getByLabel('نظر شما (اختیاری)').fill('عالی بود');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'ثبت امتیاز' }).click();
  // Back from the rating page returns to the exact previous page: the past tab.
  await expect(page).toHaveURL(/\/orders\?tab=past$/);
  await expect(card).toHaveCount(before - 1);
});
