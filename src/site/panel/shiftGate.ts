import type { PanelRouteName } from './panelUrls';

/**
 * Browsers only allow sound after a tap, so the live pages (orders and one order) open the «شروع شیفت» page
 * first in every page load (KAN-160). The other pages need no live orders and stay open.
 */
export const needsShift = (name: PanelRouteName, started: boolean): boolean =>
  !started && (name === 'panel' || name === 'panelOrder');

let target: string | null = null;

/** Live panel pages a deep link may come back to after the shift has started (own site, relative, no shift page). */
const LIVE_TARGET = /^\/panel(?:\/orders\/[^/?#]+)?$/;

/** The live page the user asked for, kept until the «شروع شیفت» tap (so `/panel/orders/:id` survives it). */
export function rememberShiftTarget(url: string): void {
  if (LIVE_TARGET.test(url)) target = url;
}

/** Hands the remembered page back, once. */
export function takeShiftTarget(): string | null {
  const t = target;
  target = null;
  return t;
}
