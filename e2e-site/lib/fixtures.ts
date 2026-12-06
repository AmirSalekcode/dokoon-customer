import { readFileSync } from 'node:fs';
import { test as base, expect, type Page } from '@playwright/test';

/**
 * Shared e2e helpers of the site (KAN-177): the `test` every journey uses (reduced motion, so entrances do
 * not move what a test clicks), an axe check and the horizontal-scroll check.
 */
export const test = base.extend<{ calmMotion: void }>({
  calmMotion: [
    async ({ page }, use) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await use();
    },
    { auto: true },
  ],
});
export { expect };

const axeSource = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');

/**
 * Axe rules switched off for known limits of shared components (docs/site-components.md); a fix belongs to
 * the shared components and the customer app.
 */
export const SHARED_LIMITS = ['label-content-name-mismatch', 'nested-interactive', 'color-contrast'];

/** serious/critical axe violations of the whole page, as readable lines. */
export async function axe(page: Page, disabled: string[] = []): Promise<string[]> {
  await page.evaluate(axeSource);
  return page.evaluate(async (off) => {
    type Result = { violations: { id: string; impact: string; nodes: { html: string }[] }[] };
    type Axe = { run: (el: Document, o: object) => Promise<Result> };
    const rules = Object.fromEntries(off.map((id) => [id, { enabled: false }]));
    const result = await (window as unknown as { axe: Axe }).axe.run(document, { rules });
    return result.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 160)).join(' | ')}`);
  }, disabled);
}

/** Pixels the page scrolls sideways (0 = none). */
export const sideScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
