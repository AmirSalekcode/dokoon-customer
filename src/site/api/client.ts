import createClient from 'openapi-fetch';
import { createHttp, type HttpOptions } from '@/api/http';
import type { paths } from '@/api/schema';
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

/** Tells the server a request comes from the site (cookie session), like the courier's header (D-193). */
export const CLIENT_HEADER = 'X-Dokoon-Client';
export const SITE_CLIENT = 'site-web';

function cookieHttp(refreshPath: string, { baseUrl = apiBaseUrl(), onSignedOut, ...http }: Options) {
  const session = cookieSession({ baseUrl, refreshPath, onSignedOut, client: [CLIENT_HEADER, SITE_CLIENT] });
  return { baseUrl, credentials: 'include' as const, fetch: createHttp({ ...http, ...session.http }) };
}

/** Customer contract (contract/dokoon-openapi.yaml). */
export const createSiteApi = (opts: Options = {}) => createClient<paths>(cookieHttp('/auth/refresh', opts));
/** Restaurant contract, for the owner's pages. */
export const createSiteRestaurantApi = (opts: Options = {}) =>
  createClient<PanelPaths>(cookieHttp('/r/auth/refresh', opts));

export type SiteApi = ReturnType<typeof createSiteApi>;
export type SiteRestaurantApi = ReturnType<typeof createSiteRestaurantApi>;
