import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

// KAN-127: the site must run under the production CSP from docker/nginx.site.conf (no inline script,
// self-hosted fonts). The policy is read from the real config, so a stricter header is tested here too.
// Same-origin API: the placeholder renders to nothing (scripts/site-nginx.mjs).
const conf = readFileSync(new URL('../docker/nginx.site.conf', import.meta.url), 'utf8');
const CSP = conf.match(/Content-Security-Policy "([^"]+)"/)![1].replace('__API_ORIGIN__', '');

test('boots under the production Content-Security-Policy without violations', async ({ page }) => {
  const violations: string[] = [];
  page.on('console', (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) violations.push(m.text());
  });
  await page.route('**/*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': CSP } });
  });
  await page.goto('/');
  await expect(page.getByRole('main')).toBeVisible();
  const fontLoaded = await page.evaluate(() =>
    document.fonts.load('400 16px "Yekan Bakh"').then((f) => f.length > 0),
  );
  expect(fontLoaded).toBe(true);
  expect(violations).toEqual([]);
});
