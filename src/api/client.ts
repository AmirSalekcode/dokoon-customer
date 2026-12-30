import createClient from 'openapi-fetch';
import type { paths } from './schema';
import { createHttp } from './http';
import { withServiceArea } from './serviceArea';
import { tokenSession } from './sessionAdapter';
import { useSession } from '@/auth/session';
import { apiBaseUrl } from '@/lib/apiBase';

export { apiBaseUrl };

let refreshing: Promise<boolean> | null = null;

async function refreshTokens(baseUrl: string): Promise<boolean> {
  const { refreshToken, setSession, clear } = useSession.getState();
  if (!refreshToken) return false;
  refreshing ??= (async () => {
    try {
      const res = await fetch(`${baseUrl}/auth/refresh`, {
        method: 'POST',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) {
        clear();
        return false;
      }
      const body = (await res.json()) as { accessToken?: string; refreshToken?: string };
      if (!body.accessToken || !body.refreshToken) return false;
      setSession({ accessToken: body.accessToken, refreshToken: body.refreshToken });
      return true;
    } catch {
      return false;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

export function createApi(baseUrl = apiBaseUrl()) {
  return createClient<paths>({
    baseUrl,
    // Signed in with tokens only: a site cookie on the same host makes the server refuse the request (403).
    credentials: 'omit',
    fetch: withServiceArea(
      createHttp(
        tokenSession({
          getAccessToken: () => useSession.getState().accessToken,
          refresh: () => refreshTokens(baseUrl),
        }).http,
      ),
    ),
  });
}

/** Typed client generated from contract/dokoon-openapi.yaml (`npm run api:gen`). */
export const api = createApi();
export type Api = ReturnType<typeof createApi>;
