import createClient from 'openapi-fetch';
import { createHttp, type HttpOptions } from '@/api/http';
import type { paths } from '@/api/schema';
import { withServiceArea } from '@/api/serviceArea';
import { cookieSession } from '@/api/sessionAdapter';
import { apiBaseUrl } from '@/lib/apiBase';
import type { PanelPaths } from '@/panel/public';

/**
 * The site's clients: the same contracts and HTTP layer (timeout, retry, error kinds) as the apps, with
 * the cookie session (D-150). The customer app's own client is not imported: it carries token storage.
 */
type Options = Pick<HttpOptions, 'retries' | 'timeoutMs' | 'isOnline'> & {
  baseUrl?: string;
  onSignedOut?: () => void;
};

/** Tells the server which browser client is calling; it sets the cookie session only for these names (D-256). */
export const CLIENT_HEADER = 'X-Loghmechi-Client';
export const CUSTOMER_CLIENT = 'customer-web';
export const RESTAURANT_CLIENT = 'restaurant-web';

function cookieHttp(auth: string, client: string, { baseUrl = apiBaseUrl(), onSignedOut, ...http }: Options) {
  const session = cookieSession({
    baseUrl,
    refreshPath: `${auth}/refresh`,
    csrfPath: `${auth}/csrf`,
    onSignedOut,
    client: [CLIENT_HEADER, client],
  });
  return { baseUrl, credentials: 'include' as const, fetch: createHttp({ ...http, ...session.http }) };
}

/** Customer contract (contract/dokoon-openapi.yaml). */
export const createSiteApi = (opts: Options = {}) => {
  const http = cookieHttp('/auth', CUSTOMER_CLIENT, opts);
  return createClient<paths>({ ...http, fetch: withServiceArea(http.fetch) });
};
/** Restaurant contract, for the owner's pages. */
export const createSiteRestaurantApi = (opts: Options = {}) =>
  createClient<PanelPaths>(cookieHttp('/r/auth', RESTAURANT_CLIENT, opts));

export type SiteApi = ReturnType<typeof createSiteApi>;
export type SiteRestaurantApi = ReturnType<typeof createSiteRestaurantApi>;
