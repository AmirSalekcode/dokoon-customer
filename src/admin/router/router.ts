import { create } from 'zustand';

/**
 * Admin router (D-200): the site's History-API pattern, cut down to what the admin needs. The site router is
 * bound to the site's route table (overlays, scroll, parents), so the admin keeps its own small table here
 * instead of moving and generalizing finished site code. No react-router.
 */
export type Role = 'super' | 'city';
interface RouteDef {
  path: string;
  /** null = public (sign-in); otherwise the roles that may open it (KAN-210). */
  roles: readonly Role[] | null;
}

const BOTH: readonly Role[] = ['super', 'city'];
const SUPER: readonly Role[] = ['super'];
export const ROUTES = {
  login: { path: '/login', roles: null },
  home: { path: '/', roles: BOTH },
  forbidden: { path: '/403', roles: BOTH },
  restaurants: { path: '/restaurants', roles: BOTH },
  restaurant: { path: '/restaurant', roles: BOTH },
  couriers: { path: '/couriers', roles: BOTH },
  courier: { path: '/courier', roles: BOTH },
  fleets: { path: '/fleets', roles: BOTH },
  shebaRequests: { path: '/sheba-requests', roles: SUPER },
  dishPhotos: { path: '/dish-photos', roles: BOTH },
  customers: { path: '/customers', roles: BOTH },
  customer: { path: '/customer', roles: BOTH },
  orders: { path: '/orders', roles: BOTH },
  order: { path: '/order', roles: BOTH },
  live: { path: '/live', roles: BOTH },
  payments: { path: '/payments', roles: BOTH },
  payment: { path: '/payment', roles: BOTH },
  paymentMismatches: { path: '/payments/mismatches', roles: BOTH },
  refunds: { path: '/payments/refunds', roles: BOTH },
  paymentRules: { path: '/payments/rules', roles: BOTH },
  restaurantRequests: { path: '/requests/restaurants', roles: BOTH },
  courierRequests: { path: '/requests/couriers', roles: BOTH },
  request: { path: '/request', roles: BOTH },
  gateways: { path: '/gateways', roles: SUPER },
  finance: { path: '/finance', roles: SUPER },
  settlements: { path: '/settlements', roles: BOTH },
  settlementsCourier: { path: '/settlements/couriers', roles: BOTH },
  restaurantDebts: { path: '/restaurant-debts', roles: BOTH },
  banners: { path: '/banners', roles: BOTH },
  discountCodes: { path: '/discount-codes', roles: BOTH },
  tickets: { path: '/tickets', roles: BOTH },
  ticket: { path: '/ticket', roles: BOTH },
  supportSettings: { path: '/support-settings', roles: BOTH },
  reviews: { path: '/reviews', roles: BOTH },
  content: { path: '/content', roles: SUPER },
  cities: { path: '/cities', roles: SUPER },
  admins: { path: '/admins', roles: SUPER },
  settings: { path: '/settings', roles: SUPER },
  log: { path: '/log', roles: SUPER },
} satisfies Record<string, RouteDef>;
export type RouteName = keyof typeof ROUTES;

export function matchPath(pathname: string): RouteName | null {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return (Object.keys(ROUTES) as RouteName[]).find((n) => ROUTES[n].path === clean) ?? null;
}

interface RouterState {
  url: string;
  /** null = unknown URL (404). */
  route: RouteName | null;
  query: URLSearchParams;
}

const read = (): RouterState => ({
  url: location.pathname + location.search,
  route: matchPath(location.pathname),
  query: new URLSearchParams(location.search),
});

export const useAdminRouter = create<RouterState>(() => read());

const sync = () => useAdminRouter.setState(read());

export function goUrl(url: string, mode: 'push' | 'replace' = 'push') {
  if (mode === 'push' && url === location.pathname + location.search) return;
  if (mode === 'push') history.pushState(null, '', url);
  else history.replaceState(null, '', url);
  sync();
}

export function pathOf(name: RouteName, query: Record<string, string | undefined> = {}): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v) q.set(k, v);
  const s = q.toString();
  return s ? `${ROUTES[name].path}?${s}` : ROUTES[name].path;
}

/** Only same-app paths may be a target after sign-in (no open redirect). */
export function safeAfter(after: string | null): string {
  if (!after || !/^\/(?![/\\])/.test(after)) return '/';
  return matchPath(after.split('?')[0]) && !after.startsWith('/login') ? after : '/';
}

/** Starts listening to «back»/«forward». Returns the cleanup. */
export function initAdminRouter(): () => void {
  sync();
  window.addEventListener('popstate', sync);
  return () => window.removeEventListener('popstate', sync);
}
