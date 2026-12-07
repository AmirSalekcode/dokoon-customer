import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

// KAN-207: the shell loads under the production CSP (same-origin API, so the host lists are empty).
const conf = readFileSync(new URL('../docker/nginx.admin.conf', import.meta.url), 'utf8');
const CSP = conf.match(/Content-Security-Policy "([^"]+)"/)![1].replace(/\$\{SITE_CSP_\w+\}/g, '');

test('/login loads right-to-left without console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => {
    // A guest's session check (GET /admin/me, then refresh) answers 401 by design.
    if (m.type() === 'error' && !m.text().includes('status of 401')) errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', async (route) => {
    if (route.request().resourceType() !== 'document') return route.fallback();
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': CSP } });
  });
  await page.goto('/login');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(errors).toEqual([]);
});
