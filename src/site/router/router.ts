import { create } from 'zustand';
import {
  buildPath,
  matchUrl,
  OVERLAYS,
  overlayOf,
  parentUrl,
  ROUTES,
  type Auth,
  type OverlayKind,
  type Params,
  type Query,
  type RouteMatch,
  type RouteName,
} from './routes';

/**
 * Thin History-API router (D-152). Each history entry carries its position (`dkIdx`): above 0 the previous
 * entry belongs to the site, so «back» is the browser's own back; at 0 it is the logical parent.
 */
/** `role`: signed in, but the account has no right to this area («role mismatch» page). */
export type Access = boolean | 'unknown' | 'role';
export type AccessCheck = (auth: Auth) => Access;

interface RouterState {
  url: string;
  /** null = unknown URL (404). */
  match: RouteMatch | null;
  /** Protected page while the session is still being read: show loading, not the page. */
  pending: boolean;
  /** Where the view scrolls once the page has rendered. */
  scrollY: number;
}

/** Until a session exists (KAN-135) everyone is a guest. */
let check: AccessCheck = (auth) => auth === 'public';
let index = 0;
const scrolls = new Map<number, number>();

const currentUrl = () => window.location.pathname + window.location.search;
/** `dkOverlay`: this entry was pushed to open an overlay, so closing it is the browser's «back». */
type Entry = { dkIdx?: number; dkOverlay?: boolean } | null;
const entry = () => window.history.state as Entry;
const hasOverlay = (url: string) => !!overlayOf(matchUrl(url)?.query);

export const useRouter = create<RouterState>(() => ({
  url: currentUrl(),
  match: matchUrl(currentUrl()),
  pending: false,
  scrollY: 0,
}));

/** Reads the address bar into the store, applying the access guard. */
function sync(scrollY: number) {
  let url = currentUrl();
  let match = matchUrl(url);
  let access: Access = true;
  if (match && ROUTES[match.name].auth !== 'public') access = check(ROUTES[match.name].auth);
  if (access === false || access === 'role') {
    // Replace, so «back» from the login page does not return to the protected one.
    url = access === 'role' ? buildPath('rolemis') : buildPath('login', {}, { after: url });
    window.history.replaceState({ dkIdx: index }, '', url);
    match = matchUrl(url);
  }
  useRouter.setState({ url, match, pending: access === 'unknown', scrollY });
}

export function setAccessCheck(next: AccessCheck) {
  check = next;
  sync(useRouter.getState().scrollY);
}

function navigate(url: string, mode: 'push' | 'replace') {
  if (mode === 'push' && url === currentUrl()) return;
  if (mode === 'push') {
    scrolls.set(index, window.scrollY);
    index += 1;
    window.history.pushState({ dkIdx: index }, '', url);
    sync(0);
  } else {
    const dkOverlay = !!entry()?.dkOverlay && hasOverlay(url);
    const samePage = new URL(url, window.location.href).pathname === window.location.pathname;
    window.history.replaceState({ dkIdx: index, dkOverlay }, '', url);
    // A filter or tab keeps the place; another page (the order was placed) opens at its top.
    sync(samePage ? window.scrollY : 0);
  }
}

function withOverlay(next?: [OverlayKind, string]): string {
  const url = new URL(window.location.href);
  for (const key of OVERLAYS) url.searchParams.delete(key);
  if (next) url.searchParams.set(...next);
  return url.pathname + url.search;
}

/** Opens an overlay over the current page; an already open one is replaced, never stacked. */
export function openOverlay(kind: OverlayKind, value = '1') {
  const url = withOverlay([kind, value]);
  if (hasOverlay(currentUrl())) return navigate(url, 'replace');
  scrolls.set(index, window.scrollY);
  index += 1;
  window.history.pushState({ dkIdx: index, dkOverlay: true }, '', url);
  sync(window.scrollY);
}

export function closeOverlay() {
  if (!hasOverlay(currentUrl())) return;
  if (entry()?.dkOverlay) window.history.back();
  // Opened by a link straight to it: stay on the page.
  else navigate(withOverlay(), 'replace');
}

export const go = (name: RouteName, params?: Params, query?: Query) =>
  navigate(buildPath(name, params, query), 'push');
/** Same history entry: filters, tabs, redirects. */
export const replace = (name: RouteName, params?: Params, query?: Query) =>
  navigate(buildPath(name, params, query), 'replace');
export const goUrl = (url: string) => navigate(url, 'push');
export const replaceUrl = (url: string) => navigate(url, 'replace');

export function back() {
  if (index > 0) {
    window.history.back();
    return;
  }
  const parent = parentUrl(currentUrl());
  if (!parent) return;
  window.history.replaceState({ dkIdx: 0 }, '', parent);
  sync(0);
}

/**
 * Leaves a step that must not be reachable by «back» (the code page): drops the current entry and puts
 * `url` in place of the one before it.
 */
export function replaceBack(url: string) {
  if (index === 0) return navigate(url, 'replace');
  window.addEventListener('popstate', () => navigate(url, 'replace'), { once: true });
  window.history.back();
}

function onPop(e: PopStateEvent) {
  scrolls.set(index, window.scrollY);
  index = (e.state as { dkIdx?: number } | null)?.dkIdx ?? 0;
  sync(scrolls.get(index) ?? 0);
}

/** Starts listening and reads the first URL. Safe to call again; returns the cleanup. */
export function initRouter(): () => void {
  window.removeEventListener('popstate', onPop);
  // A reload keeps the entry's state, so «back» still knows there is a page behind it.
  index = entry()?.dkIdx ?? 0;
  window.history.replaceState({ ...entry(), dkIdx: index }, '');
  // Scroll is restored by the view after the page has rendered, not by the browser.
  window.history.scrollRestoration = 'manual';
  window.addEventListener('popstate', onPop);
  sync(0);
  return () => window.removeEventListener('popstate', onPop);
}
