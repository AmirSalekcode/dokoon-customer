import type { ProxyOptions } from 'vite';
import { BRAND } from '../../src/brand/index';

/** Subdomain each app is served from in production; the backend only accepts writes from these origins. */
const SUBDOMAIN = {
  customer: 'app.',
  panel: 'panel.',
  courier: 'courier.',
  admin: 'admin.',
  site: '',
} as const;

/**
 * Dev/preview only: `BACKEND_URL=http://127.0.0.1:8090 npm run dev:panel` runs an app against a real
 * backend on the same origin, so its `__Host-` cookies work. The contract base is `/api/v1`, the backend
 * serves `/v1`. The backend checks `Origin` on cookie writes, so the proxy sends the app's production one.
 * Unset = no proxy (mock mode and the tests are unchanged).
 */
export function backendProxy(
  app: keyof typeof SUBDOMAIN,
  target = process.env.BACKEND_URL,
): Record<string, ProxyOptions> | undefined {
  if (!target) return undefined;
  return {
    '/api/v1': {
      target,
      changeOrigin: true,
      ws: true,
      // The backend issues its Secure cookies only over HTTPS; production has a TLS proxy in front of it.
      headers: { 'X-Forwarded-Proto': 'https', origin: `https://${SUBDOMAIN[app]}${BRAND.domain}` },
      rewrite: (path) => path.replace(/^\/api\/v1/, '/v1'),
    },
  };
}
