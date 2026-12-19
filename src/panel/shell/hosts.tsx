import { splitComponent } from '../lazy';

/**
 * Overlays (new-order alert, prep, reasons) and the receipt are only needed after sign-in, so they are separate
 * chunks; `preloadHosts()` runs when sign-in succeeds so the first alert never waits for the network.
 */
const overlayHost = splitComponent<{ onLogout?: () => void }>(() =>
  import('./PanelOverlayHost').then((m) => ({ default: m.PanelOverlayHost })),
);
const printHost = splitComponent<object>(() =>
  import('../orders/print').then((m) => ({ default: m.PrintHost })),
);

export const LazyOverlayHost = overlayHost.Component;
export const LazyPrintHost = printHost.Component;

export function preloadHosts() {
  void overlayHost.preload();
  void printHost.preload();
}
