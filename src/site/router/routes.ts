/**
 * URL table of the public site (ROADMAP-SITE.md §3, D-152): route name ↔ path, who may open it and the
 * logical parent used by «back» after a direct entry.
 */
export type Auth = 'public' | 'customer' | 'owner';

interface RouteDef {
  /** `:name` segments are parameters. */
  path: string;
  auth: Auth;
  parent: string | null;
}

const def = (path: string, parent: string | null, auth: Auth = 'public'): RouteDef => ({
  path,
  parent,
  auth,
});
const customer = (path: string, parent: string) => def(path, parent, 'customer');
const owner = (path: string, parent: string) => def(path, parent, 'owner');

const TABLE = {
  home: def('/', null),
  restaurants: def('/restaurants', 'home'),
  search: def('/search', 'home'),
  restaurant: def('/r/:id', 'restaurants'),
  restinfo: def('/r/:id/info', 'restaurant'),
  offers: def('/offers', 'home'),
  campaign: def('/campaign/:id', 'offers'),
  cart: def('/cart', 'home'),
  checkout: customer('/checkout', 'cart'),
  gateway: customer('/pay/gateway', 'checkout'),
  payreturn: customer('/pay/return', 'orders'),
  orders: customer('/orders', 'home'),
  track: customer('/orders/:id', 'orders'),
  paid: customer('/orders/:id/paid', 'orders'),
  payfail: customer('/orders/:id/payfail', 'orders'),
  cancel: customer('/orders/:id/cancel', 'track'),
  report: customer('/orders/:id/report', 'track'),
  rateorder: customer('/orders/:id/rate', 'track'),
  addresses: customer('/addresses', 'account'),
  addaddr: customer('/addresses/new', 'addresses'),
  promos: customer('/promos', 'account'),
  notifs: customer('/notifications', 'account'),
  account: customer('/account', 'home'),
  editprof: customer('/account/edit', 'account'),
  settings: customer('/account/settings', 'account'),
  favs: customer('/account/favorites', 'account'),
  invite: customer('/account/invite', 'account'),
  rateapp: customer('/account/rate-app', 'account'),
  login: def('/login', 'home'),
  otp: def('/login/otp', 'login'),
  setup: def('/setup', 'home'),
  rolemis: def('/setup/role-mismatch', 'login'),
  noowner: def('/setup/no-owner', 'login'),
  apply: def('/apply', 'home'),
  support: def('/support', 'home'),
  newticket: customer('/support/new', 'support'),
  ticket: customer('/support/tickets/:id', 'support'),
  about: def('/about', 'home'),
  terms: def('/terms', 'home'),
  privacy: def('/privacy', 'home'),
  partnerTerms: def('/partner-terms', 'home'),
  cookies: def('/cookies', 'home'),
  social: def('/socials', 'home'),
  install: def('/install', 'home'),
  faq: def('/faq', 'home'),
  panel: owner('/panel', 'home'),
  panelShift: owner('/panel/shift', 'panel'),
  panelOrder: owner('/panel/orders/:id', 'panel'),
  panelMenu: owner('/panel/menu', 'panel'),
  panelFood: owner('/panel/menu/:foodId', 'panelMenu'),
  panelHours: owner('/panel/hours', 'panel'),
  panelSettings: owner('/panel/settings', 'panel'),
  panelAccount: owner('/panel/account', 'panel'),
  panelReports: owner('/panel/reports', 'panel'),
  panelSettlements: owner('/panel/settlements', 'panel'),
  panelSettlement: owner('/panel/settlements/:id', 'panelSettlements'),
} satisfies Record<string, RouteDef>;

export type RouteName = keyof typeof TABLE;
export const ROUTES: Record<RouteName, RouteDef & { parent: RouteName | null }> = TABLE as Record<
  RouteName,
  RouteDef & { parent: RouteName | null }
>;

export type Params = Record<string, string>;
export type Query = Record<string, string | undefined>;
export interface RouteMatch {
  name: RouteName;
  params: Params;
  query: Params;
}

/** Query keys that mean «an overlay is open» (one at a time); the value is its id or `1`. */
export const OVERLAYS = [
  'food',
  'filter',
  'address',
  'confirm',
  'dlg',
  'delconfirm',
  'review',
  'menu',
] as const;
export type OverlayKind = (typeof OVERLAYS)[number];

export function overlayOf(query: Params | undefined): { kind: OverlayKind; value: string } | null {
  const kind = OVERLAYS.find((k) => query?.[k]);
  return kind ? { kind, value: query![kind] } : null;
}

/** Only used to resolve relative URLs; never navigated to. */
const BASE = 'https://site.invalid';

export function buildPath(name: RouteName, params: Params = {}, query: Query = {}): string {
  const path = ROUTES[name].path.replace(/:(\w+)/g, (_, key: string) =>
    encodeURIComponent(params[key] ?? ''),
  );
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v) search.set(k, v);
  const q = search.toString();
  return q ? `${path}?${q}` : path;
}

const segments = (path: string) => path.split('/').filter(Boolean);

function matchPattern(pattern: string, parts: string[]): Params | null {
  const want = segments(pattern);
  if (want.length !== parts.length) return null;
  const params: Params = {};
  for (let i = 0; i < want.length; i++) {
    if (want[i].startsWith(':')) {
      try {
        params[want[i].slice(1)] = decodeURIComponent(parts[i]);
      } catch {
        return null;
      }
    } else if (want[i] !== parts[i]) return null;
  }
  return params;
}

/** Fixed segments win over parameters (`/addresses/new` is not an id). */
const ORDERED = (Object.keys(ROUTES) as RouteName[]).sort(
  (a, b) => ROUTES[a].path.split(':').length - ROUTES[b].path.split(':').length,
);

/** The route of a path (+ query), or null for an unknown URL (404). */
export function matchUrl(url: string): RouteMatch | null {
  const parsed = new URL(url.startsWith('/') ? BASE + url : url, BASE);
  const parts = segments(parsed.pathname);
  for (const name of ORDERED) {
    const params = matchPattern(ROUTES[name].path, parts);
    if (params) return { name, params, query: Object.fromEntries(parsed.searchParams) };
  }
  return null;
}

/** Where «back» goes when there is no in-app history. null = already at home. */
export function parentUrl(url: string): string | null {
  const match = matchUrl(url);
  if (!match) return '/';
  const parent = ROUTES[match.name].parent;
  return parent ? buildPath(parent, match.params) : null;
}

/** The `after` login target: a same-origin relative path of a known page, otherwise null. */
export function safeAfter(raw: string | null | undefined): string | null {
  // No scheme, no protocol-relative form, no backslash or control character a browser would rewrite.
  // eslint-disable-next-line no-control-regex
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || /[\\\u0000- ]/.test(raw)) return null;
  const match = matchUrl(raw);
  if (!match || match.name === 'login' || match.name === 'otp') return null;
  return raw;
}
