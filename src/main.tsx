import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/global.css';
import { useTheme } from './theme/theme';
import { App } from './app/App';
import { AppErrorBoundary } from './app/AppErrorBoundary';
import { boot } from './app/boot';
import { registerPwa } from './pwa';
import { config } from './config/env';
import { useNav } from './nav/nav';
import { EntrySplash } from './components/library/EntrySplash';
import { DokoonMascot } from './components/library/DokoonMascot';
import { BRAND } from '@/brand';

// Mock builds only (e2e/integrity.spec.ts opens every screen directly). Holds no data or secrets.
if (config.useMocks) (window as unknown as { __dkNav?: typeof useNav }).__dkNav = useNav;

// Apply theme store (index.html already set data-theme pre-paint).
useTheme.getState();

void boot({
  useMocks: config.useMocks,
  startMocks: async () => (await import('./mocks/browser')).startMockWorker(),
  registerPwa,
  renderApp: () =>
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <AppErrorBoundary>
          <App />
        </AppErrorBoundary>
        {/* Entry animation (D-148): plays over the launch screen, which keeps checking the session. */}
        <EntrySplash
          character={<DokoonMascot />}
          name={BRAND.name}
          tagline="غذای محبوبت، دم در خونه‌ات"
          motion="hop"
          duration="short"
        />
      </StrictMode>,
    ),
});
