import type { BrowserContext, Page } from '@playwright/test';
import type { RouteName } from '../../src/site/router/routes';
import { expect } from './fixtures';

/**
 * Every site route as a person opens it (KAN-178), with the mock data of the mock build. The table is typed by
 * `RouteName`: a new route without an entry here does not compile, so the a11y and responsive specs always
 * cover every page.
 */
type Who = 'guest' | 'customer' | 'owner';
interface Probe {
  who: Who;
  /** The address, or a way to find one in the mock data (ids that the mock creates). */
  url: string | ((page: Page) => Promise<string>);
  /** Where the page lands when it is not the address itself (pages that only forward). */
  lands?: RegExp;
}

const api = (page: Page, path: string) =>
  page.evaluate(async (p) => {
    const res = await fetch(p, { credentials: 'include' });
    return (await res.json()) as Record<string, unknown>;
  }, path);

const firstId = (list: unknown) => ((list as { id: string }[] | undefined) ?? [])[0]?.id;

export const PROBES: Record<RouteName, Probe> = {
  home: { who: 'guest', url: '/' },
  restaurants: { who: 'guest', url: '/restaurants' },
  search: { who: 'guest', url: '/search?q=کباب' },
  restaurant: { who: 'guest', url: '/r/naghsh' },
  restinfo: { who: 'guest', url: '/r/naghsh/info' },
  offers: { who: 'guest', url: '/offers' },
  campaign: { who: 'guest', url: '/campaign/b1' },
  cart: { who: 'guest', url: '/cart' },
  checkout: { who: 'customer', url: '/checkout', lands: /\/(checkout|cart)$/ },
  gateway: { who: 'customer', url: '/pay/gateway?order=o1' },
  payreturn: { who: 'customer', url: '/pay/return?order=o1', lands: /\/orders\/o1(\/paid|\/payfail)?$/ },
  orders: { who: 'customer', url: '/orders' },
  track: { who: 'customer', url: '/orders/o1' },
  paid: { who: 'customer', url: '/orders/o1/paid', lands: /\/orders\/o1\/(paid|payfail)$/ },
  payfail: { who: 'customer', url: '/orders/o1/payfail', lands: /\/orders\/o1\/(paid|payfail)$/ },
  cancel: { who: 'customer', url: '/orders/o1/cancel' },
  report: { who: 'customer', url: '/orders/o1/report', lands: /\/support\/new\?order=o1$/ },
  rateorder: { who: 'customer', url: '/orders/o0/rate' },
  addresses: { who: 'customer', url: '/addresses' },
  addaddr: { who: 'customer', url: '/addresses/new' },
  promos: { who: 'customer', url: '/promos' },
  notifs: { who: 'customer', url: '/notifications' },
  account: { who: 'customer', url: '/account' },
  editprof: { who: 'customer', url: '/account/edit' },
  settings: { who: 'customer', url: '/account/settings' },
  favs: { who: 'customer', url: '/account/favorites' },
  invite: { who: 'customer', url: '/account/invite' },
  rateapp: { who: 'customer', url: '/account/rate-app' },
  login: { who: 'guest', url: '/login' },
  // Without a pending code, the code page sends the visitor back to the phone step.
  otp: { who: 'guest', url: '/login/otp', lands: /\/login(\/otp)?$/ },
  setup: { who: 'customer', url: '/setup' },
  rolemis: { who: 'customer', url: '/setup/role-mismatch' },
  noowner: { who: 'guest', url: '/setup/no-owner' },
  apply: { who: 'guest', url: '/apply?kind=restaurant' },
  support: { who: 'guest', url: '/support' },
  newticket: { who: 'customer', url: '/support/new' },
  ticket: { who: 'customer', url: '/support/tickets/tk-u1' },
  about: { who: 'guest', url: '/about' },
  terms: { who: 'guest', url: '/terms' },
  privacy: { who: 'guest', url: '/privacy' },
  partnerTerms: { who: 'guest', url: '/partner-terms' },
  cookies: { who: 'guest', url: '/cookies' },
  social: { who: 'guest', url: '/socials' },
  install: { who: 'guest', url: '/install' },
  faq: { who: 'guest', url: '/faq' },
  panel: { who: 'owner', url: '/panel' },
  panelShift: { who: 'owner', url: '/panel/shift' },
  panelOrder: {
    who: 'owner',
    url: async (page) => `/panel/orders/${firstId((await api(page, '/v1/r/orders?tab=prep')).items)}`,
  },
  panelMenu: { who: 'owner', url: '/panel/menu' },
  panelFood: { who: 'owner', url: '/panel/menu/m2' },
  panelHours: { who: 'owner', url: '/panel/hours' },
  panelSettings: { who: 'owner', url: '/panel/settings' },
  panelAccount: { who: 'owner', url: '/panel/account' },
  panelReports: { who: 'owner', url: '/panel/reports' },
  panelSettlements: { who: 'owner', url: '/panel/settlements' },
  panelSettlement: {
    who: 'owner',
    url: async (page) => `/panel/settlements/${firstId((await api(page, '/v1/r/settlements')).items)}`,
  },
};

/** Signs in through the mock session cookies (the server's HttpOnly session stands for them in mock builds). */
async function signInAs(context: BrowserContext, baseURL: string, who: Who) {
  if (who === 'guest') return;
  await context.addCookies([
    { name: 'dk_csrf', value: 'e2e', url: baseURL },
    { name: 'dk_mock_sid', value: who, url: baseURL },
  ]);
}

const SHIFT = 'شروع شیفت و فعال‌سازی صدا';

/** Opens the route like a person, ready to be checked (its h1 is on screen). Returns the final address. */
export async function openRoute(page: Page, baseURL: string, name: RouteName, at?: string): Promise<string> {
  const probe = at ? { ...PROBES[name], url: at } : PROBES[name];
  await signInAs(page.context(), baseURL, probe.who);
  // The intro splash plays once per tab session; these checks are about the pages under it.
  await page.addInitScript(() => sessionStorage.setItem('dk-site-intro', '1'));
  if (typeof probe.url !== 'string') {
    // Ids come from the panel's mock API, which the mock build starts with the panel page.
    await page.goto('/panel/shift');
    await expect(page.getByRole('button', { name: SHIFT })).toBeVisible();
  }
  const url = typeof probe.url === 'string' ? probe.url : await probe.url(page);
  await page.goto(url);
  // The panel's orders need the «شروع شیفت» tap once per page load (D-176); the shift page is that tap.
  if (probe.who === 'owner' && name !== 'panelShift' && /\/panel\/shift$/.test(page.url())) {
    await page.getByRole('button', { name: SHIFT }).click();
  }
  const path = new URL(url, baseURL).pathname;
  await expect(page).toHaveURL(
    probe.lands ?? new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\?|$)`),
  );
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  // Lazy pages and their data are in once nothing is loading any more.
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  return page.url();
}
