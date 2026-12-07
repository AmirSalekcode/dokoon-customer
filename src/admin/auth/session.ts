import { create } from 'zustand';
import { ApiError } from '@/api/errors';
import { createAdminApi, type AdminApi } from '../api/client';
import type { components } from '../api/schema';
import { inlineAuthStatus } from './loginFlow';

/**
 * Admin session (D-195): the HttpOnly cookie is the session, so the panel only knows who is signed in
 * (`GET /admin/me`) — nothing is kept in web storage. 15 minutes without activity end it (server too).
 */
export type AdminMe = components['schemas']['AdminMe'];
export type SessionStatus = 'unknown' | 'signedOut' | 'signedIn' | 'expired';
export const IDLE_MS = 15 * 60 * 1000;

export const useAdminSession = create<{ status: SessionStatus; me: AdminMe | null }>(() => ({
  status: 'unknown',
  me: null,
}));

export const signIn = (me: AdminMe) => useAdminSession.setState({ status: 'signedIn', me });
export const signOut = () => useAdminSession.setState({ status: 'signedOut', me: null });
const expire = () => useAdminSession.setState({ status: 'expired', me: null });

/** The server refused the session: a live one has expired; a guest just stays signed out. */
export function onServerSignedOut() {
  if (useAdminSession.getState().status === 'signedIn') expire();
  else signOut();
}

let api: AdminApi | null = null;
export const adminApi = () =>
  (api ??= createAdminApi({ onSignedOut: onServerSignedOut, inlineStatus: inlineAuthStatus }));

/** Reads who is signed in (start of the app). */
export async function loadMe(): Promise<void> {
  try {
    const { data } = await adminApi().GET('/admin/me');
    if (data) signIn(data);
    else signOut();
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) onServerSignedOut();
    else throw err;
  }
}

export async function logout(): Promise<void> {
  try {
    await adminApi().POST('/admin/auth/logout');
  } finally {
    signOut();
  }
}

const ACTIVITY = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;

/** Ends a signed-in session after IDLE_MS without input. Returns the cleanup. */
export function startIdleTimer(
  endOnServer: () => Promise<unknown> = () => adminApi().POST('/admin/auth/logout'),
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const arm = () => {
    clearTimeout(timer);
    if (useAdminSession.getState().status !== 'signedIn') return;
    timer = setTimeout(() => {
      expire();
      void endOnServer().catch(() => undefined);
    }, IDLE_MS);
  };
  const unsubscribe = useAdminSession.subscribe((s, prev) => {
    if (s.status !== prev.status) arm();
  });
  for (const e of ACTIVITY) window.addEventListener(e, arm, { passive: true });
  arm();
  return () => {
    clearTimeout(timer);
    unsubscribe();
    for (const e of ACTIVITY) window.removeEventListener(e, arm);
  };
}
