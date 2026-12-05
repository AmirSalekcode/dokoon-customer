import { expect, test } from '@playwright/test';

// KAN-135 (D-150): the mock API runs in the browser; the session is cookies only.
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('a cookie session opens a protected page and leaves nothing in web storage', async ({
  page,
  context,
  baseURL,
}) => {
  await context.addCookies([
    { name: 'dk_csrf', value: 'e2e', url: baseURL! },
    { name: 'dk_mock_sid', value: 'customer', url: baseURL! },
  ]);
  await page.goto('/orders');
  await expect(page.locator('[data-route="orders"]')).toBeVisible();
  await expect(page).toHaveURL(/\/orders$/);
  const keys = await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]);
  expect(keys.filter((k) => /session|token|auth/i.test(k))).toEqual([]);
});

test('an expired cookie session goes to login', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: 'dk_csrf', value: 'stale', url: baseURL! }]);
  await page.goto('/orders');
  await expect(page).toHaveURL(/\/login\?after=%2Forders$/);
});

// KAN-174: after a real sign-in through the UI, no token, session id or CSRF value is in any web storage.
async function storageDump(page: import('@playwright/test').Page) {
  return page.evaluate(async () => {
    const local = Object.entries(localStorage);
    const session = Object.entries(sessionStorage);
    const dbs = indexedDB.databases ? (await indexedDB.databases()).map((d) => d.name ?? '') : [];
    const caches = 'caches' in window ? await window.caches.keys() : [];
    return { local, session, dbs, caches };
  });
}

function expectClean(dump: Awaited<ReturnType<typeof storageDump>>, csrf: string) {
  const entries = [...dump.local, ...dump.session];
  expect(entries.map(([k]) => k).filter((k) => /session|token|auth|csrf|sid/i.test(k))).toEqual([]);
  const text = entries.map(([k, v]) => `${k}=${v}`).join('\n');
  expect(text).not.toMatch(/accessToken|refreshToken|mock-access|mock-refresh|Bearer/);
  expect(text).not.toContain(csrf);
  expect(dump.dbs.filter((n) => /session|token|auth/i.test(n))).toEqual([]);
}

test('after signing in as a customer, web storage holds no session value', async ({ page, context }) => {
  await page.goto('/login');
  await page.getByLabel('شماره‌ی موبایل').fill('09131234567');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await page.getByLabel('کد تأیید').fill('1234');
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/orders');
  await expect(page.locator('[data-route="orders"]')).toBeVisible();
  const csrf = (await context.cookies()).find((c) => c.name === 'dk_csrf')?.value;
  expect(csrf).toBeTruthy();
  expectClean(await storageDump(page), csrf!);
});

test('after signing in as a restaurant owner, web storage holds no session value', async ({
  page,
  context,
}) => {
  await page.goto('/login?after=%2Fpanel');
  await page.getByRole('radio', { name: 'رستوران‌دار هستم' }).check();
  await page.getByLabel('شماره‌ی موبایل').fill('09130000001');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await page.getByLabel('کد تأیید').fill('1234');
  await expect(page).toHaveURL(/\/panel\/shift$/);
  await page.getByRole('button', { name: 'شروع شیفت و فعال‌سازی صدا' }).click();
  await expect(page).toHaveURL(/\/panel$/);
  const csrf = (await context.cookies()).find((c) => c.name === 'dk_csrf')?.value;
  expect(csrf).toBeTruthy();
  expectClean(await storageDump(page), csrf!);
});

test('a write whose CSRF header does not match is refused with a generic message', async ({
  page,
  context,
}) => {
  await page.goto('/login');
  await page.getByLabel('شماره‌ی موبایل').fill('09131234567');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await page.getByLabel('کد تأیید').fill('1234');
  await expect(page).toHaveURL(/\/$/);
  expect((await context.cookies()).some((c) => c.name === 'dk_csrf')).toBe(true);
  const answer = await page.evaluate(async () => {
    const res = await fetch('/api/v1/auth/logout', { method: 'POST', headers: { 'X-CSRF-Token': 'forged' } });
    return { status: res.status, body: await res.json() };
  });
  expect(answer).toEqual({ status: 403, body: { code: 'CSRF', message: 'درخواست نامعتبر است' } });
});
