import { defineConfig, devices } from '@playwright/test';

/**
 * E2E for the admin panel (KAN-207+), against a mock-mode build. Desktop first (≥1024 sidebar) plus a phone
 * size for the drawer layout. `ADMIN_E2E_PORT` moves the preview server for parallel local runs.
 */
const port = Number(process.env.ADMIN_E2E_PORT ?? 5182);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './e2e-admin',
  fullyParallel: true,
  retries: 0,
  reporter: [['list']],
  use: { baseURL, locale: 'fa-IR', trace: 'retain-on-failure' },
  projects: [
    {
      name: 'admin-desktop-chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'admin-mobile-chromium',
      use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } },
    },
  ],
  webServer: {
    command: `npx vite build --config vite.admin.config.ts --mode mock && npx vite preview --config vite.admin.config.ts --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
