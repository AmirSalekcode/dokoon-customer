import { defineConfig, devices } from '@playwright/test';

/**
 * E2E for the public site (KAN-126+), against a mock-mode build of the site.
 * Every spec runs at the three site sizes (KAN-177): phone 390×844, tablet 768×1024 and desktop 1280×800.
 * `SITE_E2E_PORT` moves the preview server, so parallel local runs do not share a server.
 */
const port = Number(process.env.SITE_E2E_PORT ?? 5180);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './e2e-site',
  fullyParallel: true,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL,
    viewport: { width: 390, height: 844 },
    locale: 'fa-IR',
    trace: 'retain-on-failure',
    // The cookie notice (D-160) was already closed; e2e-site/cookie-banner.spec.ts starts without it.
    storageState: {
      cookies: [],
      origins: [{ origin: baseURL, localStorage: [{ name: 'dk-site-consent', value: 'necessary' }] }],
    },
  },
  projects: [
    {
      name: 'site-mobile-chromium',
      use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } },
    },
    {
      name: 'site-tablet-chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 768, height: 1024 } },
    },
    {
      name: 'site-desktop-chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
  ],
  webServer: {
    // Built output (mock data) so the manifest, icons and SPA fallback are the real ones.
    command: `npx vite build --config vite.site.config.ts --mode mock && npx vite preview --config vite.site.config.ts --host 127.0.0.1 --port ${port} --strictPort`,
    // The mock build is a demo and so noindex (KAN-243); the e2e checks the real per-page robots rules.
    env: { VITE_SITE_NOINDEX: 'false' },
    url: baseURL,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
