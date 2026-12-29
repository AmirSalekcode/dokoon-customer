import { create } from 'zustand';
import { hydrateSecure, secureBackend, writeSecureJson } from '@/lib/secureStore';
import { readStorage, writeStorage } from '@/lib/storage';
import type { CourierStatus } from './types';

/** Keystore key of the Android app's token. The web never stores a token (HttpOnly cookie). */
export const COURIER_SESSION_KEY = 'dkc-session';

interface Persisted {
  accessToken: string | null;
  /** One-time token that renews the app's 15-minute access token (D-261). */
  refreshToken: string | null;
}
const NO_TOKENS: Persisted = { accessToken: null, refreshToken: null };

export interface CourierSessionState extends Persisted {
  /** Approval status from the last verify / `GET /c/me` (memory only; routes login → wait, reg or orders). */
  status: CourierStatus | null;
  /** Courier's name for the greeting (memory only, from verify / `GET /c/me`). */
  name: string;
  setSession: (s: {
    accessToken?: string | null;
    refreshToken?: string | null;
    status?: CourierStatus | null;
    name?: string;
  }) => void;
  setStatus: (status: CourierStatus | null) => void;
  clear: () => void;
}

const native = () => secureBackend().native;

/**
 * Courier session (security checklist: «HttpOnly cookie on the web, Keystore on Android, never localStorage»).
 * - Web/PWA: the server keeps the session in an HttpOnly cookie, so JavaScript holds no token at all and the
 *   client sends `credentials: 'include'`. Nothing here is persisted.
 * - Android app: the bearer and refresh tokens live in the Keystore (`hydrateCourierSession()` before the first render)
 *   and in memory.
 */
export const useCourierSession = create<CourierSessionState>((set, get) => ({
  ...NO_TOKENS,
  status: null,
  name: '',
  setSession: ({ accessToken, refreshToken, status, name }) => {
    // A token is only ever kept by the app; on the web a stray one is dropped.
    const old = get();
    const tokens: Persisted =
      native() && accessToken !== undefined
        ? { accessToken, refreshToken: refreshToken ?? null }
        : native()
          ? { accessToken: old.accessToken, refreshToken: old.refreshToken }
          : NO_TOKENS;
    if (native() && accessToken !== undefined) writeSecureJson(COURIER_SESSION_KEY, tokens);
    set({
      ...tokens,
      status: status === undefined ? get().status : status,
      name: name === undefined ? get().name : name,
    });
  },
  setStatus: (status) => set({ status }),
  clear: () => {
    if (native()) writeSecureJson(COURIER_SESSION_KEY, NO_TOKENS);
    set({ ...NO_TOKENS, status: null, name: '' });
  },
}));

/** Android app: load the Keystore token before the first render (no-op on the web). */
export async function hydrateCourierSession(): Promise<void> {
  if (!native()) return;
  const { accessToken, refreshToken } = await hydrateSecure<Persisted>(COURIER_SESSION_KEY, NO_TOKENS);
  useCourierSession.setState({ accessToken, refreshToken: refreshToken ?? null });
}

/**
 * «خروج» asks the server to end the cookie session; in case that call fails, the
 * page remembers that the courier signed out and starts at login without asking `GET /c/me`. Holds no
 * token or personal data; a successful code verification clears it.
 */
export const SIGNED_OUT_KEY = 'dkc-signed-out';
export const isMarkedSignedOut = () => readStorage(SIGNED_OUT_KEY) === '1';
export const markSignedOut = (on: boolean) => writeStorage(SIGNED_OUT_KEY, on ? '1' : null);
