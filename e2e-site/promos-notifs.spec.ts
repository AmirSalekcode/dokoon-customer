import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { BRAND } from '../src/brand/index';

// KAN-157 (S7.3): the user's promo codes and notifications; a notification opens only an allowed page.
const axeSource = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

async function signIn(page: Page, after: string) {
  await page.goto(after);
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel('شماره‌ی موبایل').fill('09131234567');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await page.getByLabel('کد تأیید').fill('1234');
  await expect(page).toHaveURL(after);
}

async function axe(page: Page) {
  await page.evaluate(axeSource);
  return page.evaluate(async () => {
    type Axe = {
      run: (el: Document) => Promise<{ violations: { id: string; nodes: { html: string }[] }[] }>;
    };
    const result = await (window as unknown as { axe: Axe }).axe.run(document);
    return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`);
  });
}

const noOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('promo codes: «استفاده» copies the code', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => undefined);
  await signIn(page, '/promos');
  await expect(page.getByRole('heading', { name: 'کدهای تخفیف' })).toBeVisible();
  await page.getByRole('button', { name: 'استفاده کد LOGHME10' }).click();
  await expect(page.getByText('کد LOGHME10 کپی شد')).toBeVisible();
  expect(await noOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axe(page)).toEqual([]);
});

test('notifications: a known target opens its page, back returns', async ({ page }) => {
  await signIn(page, '/notifications');
  const list = page.getByRole('list', { name: 'اعلان‌ها' });
  await expect(list.getByRole('listitem')).toHaveCount(3);
  expect(await noOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axe(page)).toEqual([]);
  // «به دکون خوش آمدید» has no target: it is only marked read.
  await list.getByText(`به ${BRAND.name} خوش آمدید`).click();
  await expect(page).toHaveURL(/\/notifications$/);
  await list.getByText(/تخفیف اولین سفارش از کباب‌سرای نقش‌جهان/).click();
  await expect(page).toHaveURL(/\/r\/naghsh$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/notifications$/);
});
