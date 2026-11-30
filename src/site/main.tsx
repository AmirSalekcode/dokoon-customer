import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/site.css';
import { config } from '@/config/env';
import { registerPwa } from '@/pwa';
import { markIos } from '@/lib/ios';
import { SiteApp } from './SiteApp';
import { loadSiteDemo } from './config/demo';
import { go } from './router/router';

// No inline script in site.html (strict CSP): the iOS field-size class is set here, before render.
// The site has no dark theme, so the theme store is never loaded.
markIos();
if (!config.useMocks) registerPwa();
// Mock builds only: E2E drives navigation before the header and pages exist.
if (config.useMocks) (window as unknown as { __dkSiteRouter?: { go: typeof go } }).__dkSiteRouter = { go };

// Dev/mock builds only (KAN-128): the design sample data, exposed for E2E and dev tools. null in production.
void loadSiteDemo().then((demo) => {
  if (demo) (window as unknown as { __dkSiteDemo?: typeof demo }).__dkSiteDemo = demo;
});

async function start() {
  // Written out literally so the production build drops the mock API and its data.
  let extra = null;
  if (import.meta.env.MODE === 'mock') {
    await (await import('./mocks/browser')).startSiteMocks();
    const { OverlayHarness } = await import('./mocks/OverlayHarness');
    extra = <OverlayHarness />;
  }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <SiteApp extra={extra} />
    </StrictMode>,
  );
}
void start();
