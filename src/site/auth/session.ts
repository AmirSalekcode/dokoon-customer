import { create } from 'zustand';
import { ApiError, type ErrorKind } from '@/api/errors';
import { CSRF_COOKIE, readCookie } from '@/api/sessionAdapter';
import type { User } from '@/api/types';
import { useCart } from '@/cart/cart';
import { announceSignedOut, listenSignedOut } from './sessionSync';
import { createSiteApi, createSiteRestaurantApi, type SiteApi, type SiteRestaurantApi } from '../api/client';
import { setAccessCheck, useRouter, type Access } from '../router/router';
import { ROUTES, type Auth } from '../router/routes';

/**
 * Who is signed in, in memory only (D-150): nothing is written to web storage. The server's cookie is the
 * session; a page reload asks `/me` (customer) or `/r/me` (owner) again, only when a page needs it.
 */
export type Role = 'customer' | 'owner';
/** `denied`: the server answered 403 — this account has no access to the area (the owner's panel). */
export type Status = 'unknown' | 'in' | 'out' | 'denied';

interface SiteSessionState {
  customer: Status;
  owner: Status;
  user: User | null;
  /** The session could not be read (server or network); the error pages show it (KAN-136). */
  error: ErrorKind | null;
}

const fresh = (): SiteSessionState => ({ customer: 'unknown', owner: 'unknown', user: null, error: null });
export const useSiteSession = create<SiteSessionState>(fresh);

const signedOut = (role: Role) =>
  useSiteSession.setState(role === 'customer' ? { customer: 'out', user: null } : { owner: 'out' });
const signedIn = (role: Role, user?: User | null) =>
  useSiteSession.setState(
    role === 'customer' ? { customer: 'in', user: user ?? null, error: null } : { owner: 'in', error: null },
  );

let api: SiteApi | null = null;
let restaurantApi: SiteRestaurantApi | null = null;
/** Created on first use, after the mocks and config are ready. */
export const siteApi = () => (api ??= createSiteApi({ onSignedOut: () => signedOut('customer') }));
export const siteRestaurantApi = () =>
  (restaurantApi ??= createSiteRestaurantApi({ onSignedOut: () => signedOut('owner') }));

const loading: Partial<Record<Role, Promise<void>>> = {};

async function read(role: Role): Promise<void> {
  // Without the CSRF cookie nobody has signed in here: no request needed.
  if (!readCookie(CSRF_COOKIE)) return signedOut(role);
  try {
    if (role === 'customer') {
      const { data } = await siteApi().GET('/me');
      if (data) signedIn(role, data);
      else signedOut(role);
    } else {
      const { data } = await siteRestaurantApi().GET('/r/me');
      if (data) signedIn(role);
      else signedOut(role);
    }
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) signedOut(role);
    else if (role === 'owner' && err instanceof ApiError && err.status === 403)
      useSiteSession.setState({ owner: 'denied', error: null });
    else useSiteSession.setState({ error: (err instanceof ApiError && err.kind) || 'e500' });
  }
}

export function loadSession(role: Role): Promise<void> {
  useSiteSession.setState({ error: null });
  return (loading[role] ??= read(role).finally(() => delete loading[role]));
}

/** Asks for a code on the sign-in of the picked role (the two contracts have their own endpoints). */
export async function requestCode(role: Role, phone: string) {
  const res =
    role === 'customer'
      ? await siteApi().POST('/auth/otp/request', { body: { phone } })
      : await siteRestaurantApi().POST('/r/auth/otp/request', { body: { phone } });
  return { status: res.response.status, data: res.data };
}

/** Customer OTP sign-in. The response's tokens are ignored: the cookie it set is the session. */
export async function signIn(phone: string, code: string) {
  const res = await siteApi().POST('/auth/otp/verify', { body: { phone, code } });
  if (res.data) signedIn('customer', res.data.user);
  return {
    status: res.response.status,
    isNewUser: res.data?.isNewUser,
    user: res.data?.user,
    error: res.error,
  };
}

/**
 * Restaurant-owner OTP sign-in. Only an `active` restaurant opens the panel; `restaurant` stays undefined
 * when the server says the number has none (403/404).
 */
export async function signInOwner(phone: string, code: string) {
  try {
    const res = await siteRestaurantApi().POST('/r/auth/otp/verify', { body: { phone, code } });
    if (res.data) {
      if (res.data.status === 'active') signedIn('owner');
      else signedOut('owner');
    }
    return { status: res.response.status, ok: !!res.data, restaurant: res.data?.status };
  } catch (err) {
    if (!(err instanceof ApiError && (err.status === 403 || err.status === 404))) throw err;
    signedOut('owner');
    return { status: err.status, ok: true, restaurant: undefined };
  }
}

/** Only the server can remove an HttpOnly cookie, so a failed call is reported, not hidden. */
export async function signOut(role: Role): Promise<void> {
  if (role === 'customer') await siteApi().POST('/auth/logout');
  else await siteRestaurantApi().POST('/r/auth/logout');
  signedOut(role);
}

/**
 * «خروج از حساب»: ends every session this browser has on the server, empties the cart and tells the other
 * tabs. If the server cannot be reached this throws and nothing is changed: the user is still signed in.
 */
export async function signOutAll(): Promise<void> {
  const { customer, owner } = useSiteSession.getState();
  if (customer === 'in') await signOut('customer');
  if (owner === 'in') await signOut('owner');
  useCart.getState().clear();
  announceSignedOut();
}

function accessFor(auth: Auth): Access {
  if (auth === 'public') return true;
  const { customer, owner } = useSiteSession.getState();
  const status = auth === 'customer' ? customer : owner;
  if (status === 'unknown') return 'unknown';
  if (status === 'in') return true;
  if (auth !== 'owner') return false;
  // The owner's area: a refused or customer-only account is told so, a guest is asked to sign in.
  if (status === 'denied') return 'role';
  return customer === 'unknown' ? 'unknown' : customer === 'in' ? 'role' : false;
}

/** After the user's name has been saved. */
export const updateUser = (user: User) => signedIn('customer', user);

/** Connects the router's guard to the session. Call before `initRouter()`; returns the cleanup. */
export function bindSession(): () => void {
  setAccessCheck(accessFor);
  const need = () => {
    const match = useRouter.getState().match;
    const auth = match && ROUTES[match.name].auth;
    const { error, owner, customer } = useSiteSession.getState();
    // A guest of the owner's area may be a customer: find out which, to say the right thing.
    if (auth === 'owner' && !error && owner === 'out' && customer === 'unknown' && !loading.customer)
      void loadSession('customer');
    if (
      auth &&
      auth !== 'public' &&
      !error &&
      useSiteSession.getState()[auth] === 'unknown' &&
      !loading[auth]
    )
      void loadSession(auth);
  };
  const offRouter = useRouter.subscribe(need);
  const offSession = useSiteSession.subscribe((s, prev) => {
    if (s.customer !== prev.customer || s.owner !== prev.owner) setAccessCheck(accessFor);
  });
  // Another tab signed out: this one has nothing to show for the user any more.
  const offTabs = listenSignedOut(() => {
    signedOut('customer');
    signedOut('owner');
    useCart.getState().clear();
  });
  need();
  return () => {
    offRouter();
    offSession();
    offTabs();
  };
}

/** Tests: forget everything read from the server. */
export function resetSiteSession(): void {
  delete loading.customer;
  delete loading.owner;
  api = null;
  restaurantApi = null;
  useSiteSession.setState(fresh());
}
