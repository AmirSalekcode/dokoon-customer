import createClient from 'openapi-fetch';
import { create } from 'zustand';
import { createHttp } from '@/api/http';
import { cookieSession } from '@/api/sessionAdapter';
import { apiBaseUrl } from '@/lib/apiBase';
import { isNative } from '@/lib/platform';
import { hydrateSecure, writeSecureJson } from '@/lib/secureStore';
import { readStorage, writeStorage } from '@/lib/storage';
import type { components, paths } from '../api/schema';

/**
 * Fleet manager client (D-257, `/f/*`). Its session is separate from the courier's: an HttpOnly cookie on
 * the web (`fleet-web`), a token pair in the Keystore in the Android app.
 */
export type FleetMe = components['schemas']['FleetMe'];
export type FleetDriver = components['schemas']['FleetDriver'];

/** Not a secret: only which page this device opens first. */
const DEVICE_KEY = 'dkc-fleet';
export const isFleetDevice = () => readStorage(DEVICE_KEY) === '1';

const SESSION_KEY = 'dkc-fleet-session';
interface Tokens {
  accessToken: string | null;
  refreshToken: string | null;
}
const NONE: Tokens = { accessToken: null, refreshToken: null };
const useTokens = create<Tokens>(() => NONE);
function keep(t: Tokens) {
  useTokens.setState(t);
  if (isNative()) writeSecureJson(SESSION_KEY, t);
}
/** Android app: load the Keystore tokens before the first render (no-op on the web). */
export async function hydrateFleetSession(): Promise<void> {
  if (isNative()) useTokens.setState(await hydrateSecure<Tokens>(SESSION_KEY, NONE));
}

export function forgetFleet() {
  keep(NONE);
  writeStorage(DEVICE_KEY, null);
}

/** A wrong code (401) or a refusal (403: not a manager, suspended fleet) is shown on the page itself. */
const inlineStatus = (status: number, request: Request) =>
  status === 403 || (status === 401 && new URL(request.url).pathname.includes('/f/auth/otp/'));

function createFleetApi() {
  const baseUrl = apiBaseUrl();
  const web = cookieSession({
    baseUrl,
    refreshPath: '/f/auth/refresh',
    csrfPath: '/f/auth/csrf',
    client: ['X-Loghmechi-Client', 'fleet-web'],
  }).http;
  let renewing: Promise<boolean> | null = null;
  const renew = async () => {
    const { refreshToken } = useTokens.getState();
    if (!refreshToken) return false;
    const res = await fetch(`${baseUrl}/f/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return false;
    const t = (await res.json()) as Partial<Tokens>;
    if (!t.accessToken || !t.refreshToken) return false;
    keep({ accessToken: t.accessToken, refreshToken: t.refreshToken });
    return true;
  };
  return createClient<paths>({
    baseUrl,
    credentials: 'include',
    fetch: createHttp({
      ...(isNative()
        ? {
            getAccessToken: () => useTokens.getState().accessToken,
            onUnauthorized: () => (renewing ??= renew().finally(() => (renewing = null))),
          }
        : web),
      inlineStatus,
    }),
  });
}

let shared: ReturnType<typeof createFleetApi> | null = null;
export const fleetApi = () => (shared ??= createFleetApi());

/** Sign in with the SMS code; null = signed in, else the message to show. */
export async function verifyFleetOtp(phone: string, code: string): Promise<string | null> {
  const { data, response } = await fleetApi().POST('/f/auth/otp/verify', { body: { phone, code } });
  if (response.status === 429) return 'چند دقیقه دیگر دوباره تلاش کنید';
  if (response.status === 403) return 'این شماره مدیر هیچ ناوگانی نیست. برای ثبت ناوگان با پشتیبانی تماس بگیرید.';
  if (!response.ok || !data) return 'کد واردشده درست نیست';
  if (isNative()) keep({ accessToken: data.accessToken ?? null, refreshToken: data.refreshToken ?? null });
  writeStorage(DEVICE_KEY, '1');
  return null;
}

export async function signOutFleet(): Promise<void> {
  try {
    await fleetApi().POST('/f/auth/logout');
  } catch {
    /* the device forgets the session either way */
  }
  forgetFleet();
}
