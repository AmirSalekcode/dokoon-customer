import createClient from 'openapi-fetch';
import { createHttp, type HttpOptions } from '@/api/http';
import { cookieSession } from '@/api/sessionAdapter';
import { apiBaseUrl } from '@/lib/apiBase';
import type { paths } from './schema';

/**
 * Admin API client (contract/dokoon-admin-openapi.yaml, KAN-208): the shared HTTP layer (timeout, retry,
 * error kinds) with the cookie session and CSRF of D-193 — no token in any web storage. Every write gets an
 * `Idempotency-Key` (a caller that repeats one user action passes its own key).
 */
export const CLIENT_HEADER = 'X-Loghmechi-Client';
export const ADMIN_CLIENT = 'admin-web';
export const IDEMPOTENCY_HEADER = 'Idempotency-Key';
const SAFE = ['GET', 'HEAD', 'OPTIONS'];

export type AdminApiOptions = Pick<HttpOptions, 'retries' | 'timeoutMs' | 'isOnline' | 'inlineStatus'> & {
  baseUrl?: string;
  onSignedOut?: () => void;
  fetchImpl?: typeof fetch;
};

export function createAdminApi({
  baseUrl = apiBaseUrl(),
  onSignedOut,
  fetchImpl,
  ...http
}: AdminApiOptions = {}) {
  const withKey: typeof fetch = (input, init) => {
    const send = fetchImpl ?? globalThis.fetch.bind(globalThis);
    const request = new Request(input, init);
    if (SAFE.includes(request.method) || request.headers.has(IDEMPOTENCY_HEADER)) return send(request);
    const headers = new Headers(request.headers);
    headers.set(IDEMPOTENCY_HEADER, crypto.randomUUID());
    return send(new Request(request, { headers }));
  };
  const session = cookieSession({
    baseUrl,
    refreshPath: '/admin/auth/refresh',
    onSignedOut,
    fetchImpl: withKey,
    client: [CLIENT_HEADER, ADMIN_CLIENT],
  });
  return createClient<paths>({
    baseUrl,
    credentials: 'include',
    fetch: createHttp({ ...http, ...session.http }),
  });
}

export type AdminApi = ReturnType<typeof createAdminApi>;
