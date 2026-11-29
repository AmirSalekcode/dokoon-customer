import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/site.css';
import { config } from '@/config/env';
import { registerPwa } from '@/pwa';
import { markIos } from '@/lib/ios';
import { SiteApp } from './SiteApp';

// No inline script in site.html (strict CSP): the iOS field-size class is set here, before render.
// The site has no dark theme, so the theme store is never loaded.
markIos();
if (!config.useMocks) registerPwa();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SiteApp />
  </StrictMode>,
);
