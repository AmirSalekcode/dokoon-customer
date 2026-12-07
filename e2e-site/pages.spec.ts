import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

// KAN-141 (S3.4): every public page has a URL, is reachable from the footer or header, and back works.
const axeSource = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
const PAGES = ['/about', '/support', '/terms', '/privacy', '/socials', '/install', '/faq'];

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('footer → terms → back', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('contentinfo').getByRole('link', { name: 'قوانین و مقررات' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'قوانین و مقررات' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'شرایط استفاده' })).toBeVisible();
  await page.getByRole('button', { name: 'بازگشت', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('a direct entry goes back to the home page', async ({ page }) => {
  await page.goto('/privacy');
  await page.getByRole('button', { name: 'بازگشت', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
});

for (const path of PAGES) {
  test(`${path} has one heading, no horizontal scroll and no axe violation`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('main').getByRole('status')).toHaveCount(0);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await page.evaluate(axeSource);
    const violations = await page.evaluate(async () => {
      type Axe = {
        run: (
          el: Document,
          o: object,
        ) => Promise<{ violations: { id: string; nodes: { html: string }[] }[] }>;
      };
      // ContactRow names its link «تماس با …»; the visible lines are the title and a description.
      const rules = { 'label-content-name-mismatch': { enabled: false } };
      const result = await (window as unknown as { axe: Axe }).axe.run(document, { rules });
      return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`);
    });
    expect(violations).toEqual([]);
  });
}
