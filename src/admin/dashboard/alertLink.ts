import { NAV } from '../nav/nav';
import { pathOf, ROUTES, type Role } from '../router/router';

/**
 * Where a dashboard alert leads: the screen named by the server's menu key — only when that screen is built
 * and the role may open it; otherwise the alert is shown without a link. The server's filter value becomes a
 * query parameter only if it is a plain code (it is also checked by the contract pattern).
 */
export function alertHref(screen: string, filter: string | undefined, role: Role): string | null {
  const item = NAV.flatMap((g) => g.items).find((i) => i.key === screen);
  if (!item?.route) return null;
  const def = ROUTES[item.route];
  if (def.roles && !def.roles.includes(role)) return null;
  const key = FILTER_KEY[screen];
  return pathOf(item.route, filter && key && /^[A-Za-z_]{1,40}$/.test(filter) ? { [key]: filter } : {});
}

/** The query parameter that carries the main filter of each screen (added with the screen itself). */
const FILTER_KEY: Record<string, string> = { pays: 'pays', live: 'live', tickets: 'status' };
