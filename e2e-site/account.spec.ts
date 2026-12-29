import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { BRAND } from '../src/brand/index';

// KAN-158 (S7.4): the customer's account on the site — profile, settings (no theme), favourites, invite.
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

const noOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('editing the name changes the header greeting', async ({ page }) => {
  await signIn(page, '/account');
  expect(await noOverflow(page)).toBeLessThanOrEqual(0);
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'ویرایش', exact: true }).click();
  await expect(page).toHaveURL(/\/account\/edit$/);
  // The server's 422 field message is shown beside the field.
  await page.getByLabel('نام و نام خانوادگی').fill('سارا ۲');
  await page.getByRole('button', { name: 'ذخیره' }).click();
  await expect(page.getByText('نام نباید عدد داشته باشد')).toBeVisible();
  await page.getByLabel('نام و نام خانوادگی').fill('سارا احمدی');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'ذخیره' }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole('banner').getByRole('link', { name: 'سارا احمدی', exact: true })).toBeVisible();
});

// KAN-187: the design's «نمایش» row switches the same theme as the footer (D-188); «عمومی» picks the city.
test('settings switch to dark mode and pick the city', async ({ page }) => {
  await signIn(page, '/account/settings');
  const main = page.getByRole('main');
  await expect(main.getByRole('switch', { name: 'وضعیت سفارش' })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await main.getByRole('switch', { name: /حالت تیره/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(main.getByRole('group', { name: 'شهر' }).getByRole('button').first()).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(await axe(page)).toEqual([]);
});

test('a restaurant marked with the heart appears in favourites and can be removed', async ({ page }) => {
  await signIn(page, '/account/favorites');
  await page.goto('/r/naghsh');
  const heart = page.getByRole('button', { name: /علاقه‌مندی‌ها/ });
  if ((await heart.getAttribute('aria-pressed')) === 'true') await heart.click();
  await expect(heart).toHaveAttribute('aria-pressed', 'false');
  await heart.click();
  await expect(heart).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/account/favorites');
  const list = page.getByRole('list', { name: 'رستوران‌های محبوب' });
  await expect(list.getByText('کباب‌سرای نقش‌جهان')).toBeVisible();
  expect(await noOverflow(page)).toBeLessThanOrEqual(0);
  // Known limits of the shared RestaurantCard (docs/site-components.md).
  expect(await axe(page, ['color-contrast', 'label-content-name-mismatch'])).toEqual([]);
  await page.getByRole('button', { name: 'حذف کباب‌سرای نقش‌جهان از علاقه‌مندی‌ها' }).click();
  await expect(list.getByText('کباب‌سرای نقش‌جهان')).toHaveCount(0);
});

test('invite shows the code; rate-app page renders', async ({ page }) => {
  await signIn(page, '/account/invite');
  await expect(page.getByText(/^[A-Z0-9]{6,12}$/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'ارسال دعوت' })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.goto('/account/rate-app');
  await expect(page.getByRole('heading', { name: `امتیاز به اپ ${BRAND.name}` })).toBeVisible();
});
