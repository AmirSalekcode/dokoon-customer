// Lighthouse mobile audit of the built app (release budget: Performance ≥ 90, Accessibility ≥ 90).
//
//   npm run build:mock && npm run preview:perf      (in another terminal)
//   npm run lighthouse                               (BASE_URL defaults to http://127.0.0.1:4173)
//
// Chromium comes from Playwright (same browser as e2e) and is started with a remote-debugging
// port; Lighthouse attaches to it. This avoids chrome-launcher, which cannot spawn Chrome on some
// Windows setups. localStorage is seeded first (cookie decision, onboarding, city) so the audit
// sees what a returning user sees, and Lighthouse is told not to wipe it.
//
// The app is a single-URL SPA (stack navigation, D-17/D-18), so Lighthouse can only audit what a
// URL opens: the start page (returning user and first visit) and a shared restaurant link (D-63).
// Every other screen is covered by the k6 speed budget (perf/pages/*.js).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import lighthouse from 'lighthouse';
import { chromium } from '@playwright/test';

export const BUDGET = { performance: 90, accessibility: 90 };

const CONSENT = { version: 1, analytics: false, decidedAt: '2026-11-18' };
const RETURNING = {
  'dk-consent': CONSENT,
  'dk-launch': { seenOnboarding: true, cityId: 'shahreza' },
};

/** Audited entry points. `seed` = localStorage before the audit (JSON values). */
export const PAGES = [
  { id: 'home', path: '/', seed: RETURNING },
  { id: 'first-visit', path: '/', seed: { 'dk-consent': CONSENT } },
  { id: 'restaurant-link', path: '/?restaurant=naghsh', seed: RETURNING },
];

/**
 * Restaurant panel (KAN-74, D-104), same budget: `LH_APP=panel` against `npm run preview:panel:perf`
 * (port 4175). The login page and the «شروع شیفت» page of a signed-in manager (mock token) are the URL
 * entry points; the screens behind the shift are covered by the panel E2E suite.
 */
export const PANEL_PAGES = [
  { id: 'panel-login', path: '/', seed: {} },
  {
    id: 'panel-shift',
    path: '/',
    seed: {
      'dk-r-session': {
        accessToken: 'r-access-0-09131234567',
        refreshToken: 'r-refresh-0-09131234567',
        status: 'active',
      },
    },
  },
];

/**
 * Courier app (KAN-106), same budget: `LH_APP=courier` against `npm run preview:courier:perf` (port 4177).
 * URL entry points: first visit (cookie card on the login page), the login page of a returning courier, and
 * the orders tab of a signed-in, online-ready courier. The web session is an HttpOnly cookie (never in
 * localStorage), so `signIn` pages sign in through the real login form first (mock OTP 1234); the mock
 * keeps that cookie for the audit. New demo offers are switched off so no alert covers the page.
 */
const COURIER_CONSENT = {
  version: 1,
  performance: false,
  analytics: false,
  decidedAt: '2026-11-28',
  synced: true,
};
export const COURIER_PAGES = [
  { id: 'courier-first-visit', path: '/', seed: {} },
  { id: 'courier-login', path: '/', seed: { 'dkc-consent': COURIER_CONSENT } },
  {
    id: 'courier-orders',
    path: '/',
    seed: { 'dkc-consent': COURIER_CONSENT, 'dkc-mock-offer-ms': 0 },
    signIn: { phone: '09131234567', code: '1234' },
  },
];

/** Pages and default URL for `LH_APP` (customer | panel | courier). */
export function target(app = 'customer') {
  if (app === 'panel') return { pages: PANEL_PAGES, base: 'http://127.0.0.1:4175' };
  if (app === 'courier') return { pages: COURIER_PAGES, base: 'http://127.0.0.1:4177' };
  return { pages: PAGES, base: 'http://127.0.0.1:4173' };
}

/** Sign in through the courier login form (phone → code) and wait for the orders tab. */
async function courierSignIn(ctx, base, { phone, code }) {
  await ctx.grantPermissions(['geolocation', 'notifications'], { origin: base });
  await ctx.setGeolocation({ latitude: 32.0105, longitude: 51.8664 });
  const page = await ctx.newPage();
  await page.goto(`${base}/`);
  await page.getByLabel('شماره‌ی موبایل').fill(phone);
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await page.getByLabel('کد ۴ رقمی').fill(code);
  await page.locator('main[data-screen="orders"]:not([hidden])').waitFor({ timeout: 15_000 });
  await page.close();
}

/** Category scores (0–100) that are under budget. */
export function failures(scores, budget = BUDGET) {
  return Object.entries(budget)
    .filter(([k, min]) => !(typeof scores[k] === 'number' && scores[k] >= min))
    .map(([k, min]) => `${k} ${scores[k] ?? 'n/a'} < ${min}`);
}

async function main() {
  const app = target(process.env.LH_APP);
  const base = (process.env.BASE_URL || app.base).replace(/\/$/, '');
  const port = Number(process.env.LH_PORT || 9223);
  const outDir = path.resolve('perf/results');
  mkdirSync(outDir, { recursive: true });

  const profile = mkdtempSync(path.join(tmpdir(), 'dk-lh-'));
  const ctx = await chromium.launchPersistentContext(profile, {
    headless: true,
    args: [`--remote-debugging-port=${port}`, '--no-sandbox'],
  });

  const summary = [];
  let failed = false;
  try {
    for (const p of app.pages) {
      // Reset storage, then seed exactly this page's state.
      const seedPage = await ctx.newPage();
      // A blank same-origin page (the app itself never runs here, so it cannot overwrite the seed).
      await seedPage.route(`${base}/__lh-seed`, (r) =>
        r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>seed</title>' }),
      );
      await seedPage.goto(`${base}/__lh-seed`);
      await seedPage.evaluate((seed) => {
        localStorage.clear();
        sessionStorage.clear();
        for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, JSON.stringify(v));
      }, p.seed);
      await seedPage.close();
      if (p.signIn) await courierSignIn(ctx, base, p.signIn);

      const res = await lighthouse(`${base}${p.path}`, {
        port,
        output: 'html',
        logLevel: 'error',
        formFactor: 'mobile',
        onlyCategories: ['performance', 'accessibility', 'best-practices'],
        disableStorageReset: true,
      });
      if (!res) throw new Error(`Lighthouse returned nothing for ${p.id}`);
      const { lhr, report } = res;
      writeFileSync(path.join(outDir, `lighthouse-${p.id}.html`), report);
      const scores = Object.fromEntries(
        Object.entries(lhr.categories).map(([k, c]) => [k, Math.round((c.score ?? 0) * 100)]),
      );
      const metrics = Object.fromEntries(
        [
          'first-contentful-paint',
          'largest-contentful-paint',
          'total-blocking-time',
          'cumulative-layout-shift',
          'speed-index',
        ].map((a) => [a, lhr.audits[a]?.displayValue ?? '']),
      );
      const fails = failures(scores);
      const failedA11y = Object.values(lhr.audits).filter(
        (a) => a.score === 0 && lhr.categories.accessibility.auditRefs.some((r) => r.id === a.id),
      );
      const a11yIssues = failedA11y.map((a) => a.id);
      const a11yDetails = failedA11y.map((a) => ({
        id: a.id,
        nodes: (a.details?.items ?? []).map((i) => ({
          selector: i.node?.selector,
          snippet: i.node?.snippet,
          explanation: i.node?.explanation,
        })),
      }));
      const shot = lhr.audits['final-screenshot']?.details?.data;
      if (typeof shot === 'string' && shot.startsWith('data:image/')) {
        const [, ext, b64] = /^data:image\/(\w+);base64,(.*)$/.exec(shot) ?? [];
        if (b64) writeFileSync(path.join(outDir, `lighthouse-${p.id}.${ext}`), Buffer.from(b64, 'base64'));
      }
      if (fails.length) failed = true;
      summary.push({ id: p.id, scores, metrics, a11yDetails, fails });
      console.log(
        `${fails.length ? '✗' : '✓'} ${p.id.padEnd(16)} ${Object.entries(scores)
          .map(([k, v]) => `${k}=${v}`)
          .join(' ')}  ${Object.entries(metrics)
          .map(([k, v]) => `${k.replace(/-/g, '_')}=${v}`)
          .join(
            ' ',
          )}${a11yIssues.length ? `  a11y: ${a11yIssues.join(',')}` : ''}${fails.length ? `  FAIL: ${fails.join('; ')}` : ''}`,
      );
    }
  } finally {
    await ctx.close();
    rmSync(profile, { recursive: true, force: true });
  }
  const summaryFile = ['panel', 'courier'].includes(process.env.LH_APP)
    ? `lighthouse-${process.env.LH_APP}-summary.json`
    : 'lighthouse-summary.json';
  writeFileSync(path.join(outDir, summaryFile), JSON.stringify(summary, null, 2));
  if (failed) process.exitCode = 1;
}

// Run only as a CLI (`node scripts/lighthouse.mjs`), not when imported by its unit test.
if (process.argv[1]?.endsWith('lighthouse.mjs')) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
