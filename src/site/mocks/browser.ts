import { setupWorker } from 'msw/browser';
import { installMockFetch } from '@/lib/mockFetch';
import { addIncomingOrder, createMockStream, setSocketFactory } from '@/panel/publicMock';
import { handlers } from './handlers';
import { installXssScenario, xssScenarioOn } from './xssScenario';

/** Mock builds only: MSW service worker, or in-page mocks when it cannot register. */
export async function startSiteMocks(): Promise<void> {
  // The owner's live orders: an in-page socket, driven by e2e through `window.__dkSiteMocks`.
  const stream = createMockStream({ newOrderEveryMs: 0 });
  setSocketFactory(stream.connect);
  (window as unknown as { __dkSiteMocks?: unknown }).__dkSiteMocks = { stream, addOrder: addIncomingOrder };
  try {
    await setupWorker(...handlers).start({
      onUnhandledFrame: 'bypass',
      quiet: true,
      serviceWorker: { url: `${import.meta.env.BASE_URL}mockServiceWorker.js` },
    });
  } catch (err) {
    console.warn('[mocks] service worker unavailable, using in-page mocks', err);
    installMockFetch(handlers);
  }
  // KAN-172: malicious server data for the XSS tests, only when asked for.
  if (xssScenarioOn()) installXssScenario();
}
