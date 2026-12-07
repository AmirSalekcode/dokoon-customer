import { setupWorker } from 'msw/browser';
import { installMockFetch } from '@/lib/mockFetch';
import { adminHandlers } from './handlers';

/** Mock builds only: MSW service worker, or in-page mocks when it cannot register. */
export async function startAdminMocks(): Promise<void> {
  try {
    await setupWorker(...adminHandlers).start({
      onUnhandledFrame: 'bypass',
      quiet: true,
      serviceWorker: { url: `${import.meta.env.BASE_URL}mockServiceWorker.js` },
    });
  } catch (err) {
    console.warn('[mocks] service worker unavailable, using in-page mocks', err);
    installMockFetch(adminHandlers);
  }
}
