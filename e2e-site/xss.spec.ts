import { expect, test, type Page } from '@playwright/test';
import { XSS_FLAG, XSS_SCENARIO_KEY, XSS_SHORT } from '../src/site/mocks/xssPayloads';

// KAN-172: with the mock «malicious data» scenario every text from the API carries <script>, onerror/onload
// handlers, javascript: links and an RTL override. On every page of the site and of the owner panel, nothing
// may run (`window.__xss` stays unset), no injected element may reach the DOM, and the payload shows as text.

const PUBLIC = [
  '/',
  '/restaurants',
  '/search?q=%DA%A9%D8%A8%D8%A7%D8%A8',
  '/r/naghsh',
  '/r/naghsh/info',
  '/r/naghsh?food=n1',
  '/offers',
  '/campaign/b1',
  '/cart',
  '/apply',
  '/apply?kind=courier',
  '/support',
  '/about',
  '/terms',
  '/privacy',
  '/socials',
  '/install',
  '/faq',
];
const CUSTOMER = [
  '/orders',
  '/orders/o1',
  '/orders/o1/report',
  '/orders/o1/cancel',
  '/addresses',
  '/addresses/new',
  '/promos',
  '/notifications',
  '/account',
  '/account/edit',
  '/account/settings',
  '/account/favorites',
  '/account/invite',
  '/account/rate-app',
];
const OWNER = [
  '/panel',
  '/panel/menu',
  '/panel/menu/m2',
  '/panel/hours',
  '/panel/settings',
  '/panel/account',
  '/panel/reports',
  '/panel/settlements',
];

test.describe.configure({ timeout: 180_000 });

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript((key) => localStorage.setItem(key, 'xss'), XSS_SCENARIO_KEY);
  page.on('dialog', (d) => d.dismiss());
});

/** In-app navigation (the router follows popstate), so the page is not reloaded between screens. */
async function go(page: Page, path: string) {
  await page.evaluate((p) => {
    const idx = ((history.state as { dkIdx?: number } | null)?.dkIdx ?? 0) + 1;
    history.pushState({ dkIdx: idx }, '', p);
    dispatchEvent(new PopStateEvent('popstate', { state: { dkIdx: idx } }));
  }, path);
}

/** Injected markup that would only exist if a payload had been parsed as HTML. */
async function injected(page: Page) {
  return page.evaluate(() => {
    // JSON-LD data blocks (KAN-243) never run; they are only safe if they hold JSON with every `<` escaped.
    const unsafeData = [...document.querySelectorAll('script[type="application/ld+json"]')].filter((s) => {
      const text = s.textContent ?? '';
      try {
        JSON.parse(text);
      } catch {
        return true;
      }
      return text.includes('<');
    });
    const bad = [
      ...document.querySelectorAll('script:not([src]):not([type="application/ld+json"])'),
      ...unsafeData,
      ...document.querySelectorAll('img[src="x"], iframe, svg[onload]'),
      ...document.querySelectorAll('[onerror], [onload], [onclick]'),
      ...[...document.querySelectorAll('a[href]')].filter((a) =>
        /^\s*(javascript|data|vbscript):/i.test(a.getAttribute('href') ?? ''),
      ),
    ];
    return bad.map((e) => e.outerHTML.slice(0, 120));
  });
}

async function walk(page: Page, paths: string[]) {
  const found: string[] = [];
  let shown = 0;
  for (const path of paths) {
    await go(page, path);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(150);
    if (await page.evaluate((f) => f in window, XSS_FLAG)) found.push(`${path}: script ran`);
    found.push(...(await injected(page)).map((e) => `${path}: ${e}`));
    // textContent, not innerText: a phone layout hides some texts, but they are still in the page.
    const text = await page.evaluate(() => document.body.textContent ?? '');
    if (text.includes('<script>window.__xss=1</script>')) shown += 1;
  }
  return { found, shown };
}

async function signInCustomer(page: Page) {
  await page.goto('/login');
  await page.getByLabel('شماره‌ی موبایل').fill('09131234567');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await page.getByLabel('کد تأیید').fill('1234');
  await expect(page).toHaveURL(/\/$/);
}

test('public pages: malicious server data is shown as text and never runs', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-route="home"]')).toBeVisible();
  const { found, shown } = await walk(page, PUBLIC);
  expect(found).toEqual([]);
  // The scenario really reached the pages: the payload is visible as plain text on many of them (static pages have no server text).
  expect(shown).toBeGreaterThan(PUBLIC.length / 3);
});

test('customer pages: malicious server data is shown as text and never runs', async ({ page }) => {
  await signInCustomer(page);
  const { found, shown } = await walk(page, CUSTOMER);
  expect(found).toEqual([]);
  expect(shown).toBeGreaterThan(CUSTOMER.length / 3);
});

test('owner panel pages: malicious server data is shown as text and never runs', async ({ page }) => {
  await page.goto('/login?after=%2Fpanel');
  await page.getByRole('radio', { name: 'رستوران‌دار هستم' }).check();
  await page.getByLabel('شماره‌ی موبایل').fill('09130000001');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await page.getByLabel('کد تأیید').fill('1234');
  await expect(page).toHaveURL(/\/panel\/shift$/);
  await page.getByRole('button', { name: 'شروع شیفت و فعال‌سازی صدا' }).click();
  await expect(page).toHaveURL(/\/panel$/);
  const { found, shown } = await walk(page, OWNER);
  expect(found).toEqual([]);
  expect(shown).toBeGreaterThan(OWNER.length / 3);
});

test('what a visitor types (note, search, apply, profile name) is shown as text and never runs', async ({
  page,
}) => {
  await page.goto(`/search?q=${encodeURIComponent(XSS_SHORT)}`);
  await page.waitForLoadState('networkidle');
  await page.goto('/apply');
  const name = page.getByLabel(/^نام/).first();
  await name.fill(XSS_SHORT);
  await expect(name).toHaveValue(XSS_SHORT);
  await signInCustomer(page);
  await go(page, '/r/naghsh');
  await page.waitForLoadState('networkidle');
  await go(page, '/account/edit');
  await page.waitForLoadState('networkidle');
  const field = page.getByLabel(/نام/).first();
  await field.fill(XSS_SHORT);
  await page.getByRole('button', { name: /ذخیره/ }).click();
  await page.waitForLoadState('networkidle');
  await go(page, '/account');
  await page.waitForLoadState('networkidle');
  expect(await page.evaluate((f) => f in window, XSS_FLAG)).toBe(false);
  expect(await injected(page)).toEqual([]);
});
