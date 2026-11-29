import { defineConfig, devices } from '@playwright/test';

/**
 * E2E for the public site (KAN-126+), against a mock-mode build of the site.
 * The site is a website: every spec runs at the phone frame 390×844 and at a 1280×800 desktop.
 */
export default defineConfig({
  testDir: './e2e-site',
  fullyParallel: true,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:5180',
    viewport: { width: 390, height: 844 },
    locale: 'fa-IR',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'site-mobile-chromium',
      use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } },
    },
    {
      name: 'site-desktop-chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
  ],
  webServer: {
    // Built output (mock data) so the manifest, icons and SPA fallback are the real ones.
    command:
      'npx vite build --config vite.site.config.ts --mode mock && npx vite preview --config vite.site.config.ts --host 127.0.0.1 --port 5180 --strictPort',
    url: 'http://127.0.0.1:5180',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
