import { buildPath, type RouteName } from '../router/routes';

/**
 * Notification `target` ({screen, id}, contract: «deep link») → a site path, only through this allowlist
 * (KAN-157). Anything else — an unknown screen, a URL, an id that is not a plain slug — is ignored, so a
 * notification can never send the user off the site or into the owner's panel.
 */
const WITH_ID: Record<string, RouteName> = {
  track: 'track',
  // «سفارش شما آمادهٔ تحویل است» (pickup, KAN-264): the server's target `order` opens tracking.
  order: 'track',
  restaurant: 'restaurant',
  campaign: 'campaign',
  ticket: 'ticket',
};
const WITHOUT_ID: Record<string, RouteName> = { orders: 'orders', offers: 'offers', promos: 'promos' };
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;

export function notificationUrl(target: unknown): string | null {
  if (!target || typeof target !== 'object') return null;
  const { screen, id } = target as { screen?: unknown; id?: unknown };
  if (typeof screen !== 'string') return null;
  if (Object.hasOwn(WITHOUT_ID, screen)) return buildPath(WITHOUT_ID[screen]);
  if (!Object.hasOwn(WITH_ID, screen) || typeof id !== 'string' || !SAFE_ID.test(id)) return null;
  return buildPath(WITH_ID[screen], { id });
}
