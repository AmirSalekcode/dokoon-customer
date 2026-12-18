import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// KAN-127, KAN-171: the site runs under the production CSP of docker/nginx.site.conf (no 'unsafe-inline',
// self-hosted fonts). The policy is read from the real template with a same-origin API, so the
// ${SITE_CSP_*} host lists render to nothing (docker/15-site-csp.envsh) — the strictest form of the policy.
const conf = readFileSync(new URL('../docker/nginx.site.conf', import.meta.url), 'utf8');
const CSP = conf.match(/Content-Security-Policy "([^"]+)"/)![1].replace(/\$\{SITE_CSP_\w+\}/g, '');

const PUBLIC = [
  '/',
  '/restaurants',
  '/search?q=%D9%BE%DB%8C%D8%AA%D8%B2%D8%A7',
  '/r/1',
  '/r/1/info',
  '/r/1?food=1',
  '/offers',
  '/cart',
  '/login',
  '/apply',
  '/apply?kind=courier',
  '/support',
  '/about',
  '/terms',
  '/privacy',
  '/socials',
  '/install',
  '/faq',
  '/no-such-page',
];
const CUSTOMER = [
  '/orders',
  '/addresses',
  '/addresses/new',
  '/support/new',
  '/support/tickets/tk-u1',
  '/promos',
  '/notifications',
  '/account',
  '/account/edit',
  '/account/settings',
  '/account/favorites',
  '/account/invite',
];
const OWNER = [
  '/panel/shift',
  '/panel/menu',
  '/panel/hours',
  '/panel/settings',
  '/panel/account',
  '/panel/reports',
  '/panel/settlements',
];

// Each walk opens many pages; 30 s is too short on a loaded CI runner.
test.describe.configure({ timeout: 120_000 });

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': CSP } });
  });
  // `securitypolicyviolation` fires for every blocked load, inline style/script and eval.
  await page.addInitScript(() => {
    const w = window as unknown as { __csp: string[] };
    w.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) =>
      w.__csp.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`),
    );
  });
});

async function violationsOn(page: Page, paths: string[]) {
  const seen: string[] = [];
  for (const path of paths) {
    await page.goto(path);
    await expect(page.locator('#root')).not.toBeEmpty();
    await page.waitForLoadState('networkidle');
    const found = await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp);
    seen.push(...found.map((v) => `${path}: ${v}`));
  }
  return seen;
}

test('boots under the production Content-Security-Policy with the self-hosted font', async ({ page }) => {
  const messages: string[] = [];
  page.on('console', (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) messages.push(m.text());
  });
  await page.goto('/');
  await expect(page.getByRole('main')).toBeVisible();
  const fontLoaded = await page.evaluate(() =>
    document.fonts.load('400 16px "Yekan Bakh"').then((f) => f.length > 0),
  );
  expect(fontLoaded).toBe(true);
  expect(messages).toEqual([]);
});

test('no CSP violation on any public page', async ({ page }) => {
  expect(await violationsOn(page, PUBLIC)).toEqual([]);
});

test('no CSP violation on the customer pages', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('شماره‌ی موبایل').fill('09131234567');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await page.getByLabel('کد تأیید').fill('1234');
  await expect(page).toHaveURL(/\/$/);
  expect(await violationsOn(page, CUSTOMER)).toEqual([]);
});

test('no CSP violation on the owner panel pages', async ({ page }) => {
  await page.goto('/login?after=%2Fpanel');
  await page.getByRole('radio', { name: 'رستوران‌دار هستم' }).check();
  await page.getByLabel('شماره‌ی موبایل').fill('09130000001');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await page.getByLabel('کد تأیید').fill('1234');
  await expect(page).toHaveURL(/\/panel\/shift$/);
  await page.getByRole('button', { name: 'شروع شیفت و فعال‌سازی صدا' }).click();
  await expect(page).toHaveURL(/\/panel$/);
  expect(await violationsOn(page, OWNER)).toEqual([]);
});
