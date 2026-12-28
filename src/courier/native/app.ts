import { BRAND } from '@/brand';
import { App as CapApp } from '@capacitor/app';
import { isNative } from '@/lib/platform';
import { isCourierTab, useCourierNav, type CourierScreen, type CourierTab } from '../nav/nav';

/** Deep-link scheme = the package id (strings.xml custom_url_scheme, AndroidManifest intent-filter). */
export const COURIER_SCHEME = 'ir.loghmechiapp.courier';
export const COURIER_HOST = `courier.${BRAND.domain}`;

/**
 * Screens a link may open (KAN-103): the three tabs and their read-only sub-pages. Never login,
 * registration, the active order steps, Sheba change or an error page; offers arrive through the alert.
 * Each sub-page opens on top of the tab it lives under, so back returns there (exact back).
 */
const PARENT: Partial<Record<CourierScreen, CourierTab>> = {
  hist: 'earn',
  settle: 'earn',
  info: 'account',
  docs: 'account',
  support: 'account',
  cookies: 'account',
};

export interface CourierLink {
  screen: CourierTab | keyof typeof PARENT;
}

/**
 * `ir.loghmechiapp.courier://orders|earn|account|hist|settle|info|docs|support|cookies`, also the same paths on
 * https://courier.loghmechiapp.ir. Anything else → null (ignored).
 */
export function parseCourierLink(url: string): CourierLink | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const scheme = u.protocol.replace(/:$/, '');
  let parts: string[];
  if (scheme === COURIER_SCHEME) parts = [u.hostname, ...u.pathname.split('/')];
  else if (scheme === 'https' && u.hostname === COURIER_HOST) parts = u.pathname.split('/');
  else return null;
  parts = parts.filter(Boolean);
  const [head] = parts;
  if (parts.length !== 1 || !head) return null;
  if (isCourierTab(head) || Object.hasOwn(PARENT, head)) return { screen: head as CourierLink['screen'] };
  return null;
}

/**
 * Open a parsed link. Ignored before the courier reaches the tabs (boot routing decides login, registration
 * or waiting), and while the new-offer alert or the active order steps are on screen: a link must never hide
 * an offer the courier has to answer or a delivery in progress.
 */
export function openCourierLink(link: CourierLink): boolean {
  const nav = useCourierNav.getState();
  const root = nav.stack[0]?.screen;
  if (!root || !isCourierTab(root)) return false;
  if (nav.overlay?.kind === 'alr' || nav.stack.some((r) => r.screen === 'order')) return false;
  if (isCourierTab(link.screen)) {
    nav.resetTo(link.screen);
    return true;
  }
  nav.resetTo(PARENT[link.screen]!);
  useCourierNav.getState().push(link.screen);
  return true;
}

/** Android: links that open the app (cold start or while running). No-op on the web. */
export function initCourierDeepLinks(): () => void {
  if (!isNative()) return () => {};
  const sub = CapApp.addListener('appUrlOpen', ({ url }) => {
    const link = parseCourierLink(url);
    if (link) openCourierLink(link);
  });
  return () => void sub.then((h) => h.remove());
}
