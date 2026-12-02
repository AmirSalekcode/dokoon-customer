import type { PanelRouteName } from './panelUrls';

/**
 * Browsers only allow sound after a tap, so the live pages (orders and one order) open the «شروع شیفت» page
 * first in every page load (KAN-160). The other pages need no live orders and stay open.
 */
export const needsShift = (name: PanelRouteName, started: boolean): boolean =>
  !started && (name === 'panel' || name === 'panelOrder');
