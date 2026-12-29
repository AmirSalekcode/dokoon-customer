import { ROUTES, type RouteName } from '../router/routes';
import { PAGE_META, sitemapPaths } from './pageMeta';

/**
 * The crawler files of the site, written at build time (KAN-241): robots.txt, a sitemap index with the static
 * pages and the restaurants, and /.well-known/security.txt. Pure functions with relative imports only, so the
 * Vite config can run them; every URL is on the build's origin (`VITE_SITE_ORIGIN`), never a fixed domain.
 */

export interface SitemapEntry {
  path: string;
  /** ISO date-time, only when the data has one. */
  lastmod?: string;
}

const xmlEscape = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

/** Path prefixes of the routes that are never indexed, the shortest that cover them all. */
export function privatePrefixes(): string[] {
  const all = (Object.keys(ROUTES) as RouteName[])
    .filter((n) => !PAGE_META[n].index)
    .map((n) => ROUTES[n].path.split('/:')[0])
    .filter((p) => p && p !== '/');
  const unique = [...new Set(all)].sort((a, b) => a.length - b.length);
  return unique.filter((p, i) => !unique.slice(0, i).some((q) => p === q || p.startsWith(`${q}/`)));
}

/** robots.txt: everything public is crawlable, private paths are not; a demo build blocks everything. */
export function robotsTxt(origin: string, noindex: boolean): string {
  if (noindex)
    return [
      '# Demo or preview build: not for search engines (KAN-241).',
      'User-agent: *',
      'Disallow: /',
      '',
    ].join('\n');
  return [
    'User-agent: *',
    'Allow: /',
    ...privatePrefixes().map((p) => `Disallow: ${p}`),
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}

export function urlset(origin: string, entries: SitemapEntry[]): string {
  const urls = entries.map((e) => {
    const lastmod = e.lastmod ? `<lastmod>${xmlEscape(e.lastmod)}</lastmod>` : '';
    return `  <url><loc>${xmlEscape(origin + e.path)}</loc>${lastmod}</url>`;
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
}

export const SITEMAPS = ['sitemap-pages.xml', 'sitemap-restaurants.xml'] as const;

/** `restaurants` false = that sitemap has no URL yet: Search Console reports an empty one as an error. */
export function sitemapIndex(origin: string, restaurants = true): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...SITEMAPS.filter((f) => restaurants || f !== 'sitemap-restaurants.xml').map(
      (f) => `  <sitemap><loc>${xmlEscape(`${origin}/${f}`)}</loc></sitemap>`,
    ),
    '</sitemapindex>',
    '',
  ].join('\n');
}

/** The static indexed pages. */
export const pageEntries = (): SitemapEntry[] => sitemapPaths().map((path) => ({ path }));

/** Restaurant pages from data: `/r/:id` for each restaurant with a usable id. */
export function restaurantEntries(list: { id?: string; updatedAt?: string }[]): SitemapEntry[] {
  const seen = new Set<string>();
  return list.flatMap((r) => {
    const id = r.id?.trim();
    if (!id || seen.has(id)) return [];
    seen.add(id);
    return [
      {
        path: ROUTES.restaurant.path.replace(':id', encodeURIComponent(id)),
        lastmod: r.updatedAt || undefined,
      },
    ];
  });
}

/** /.well-known/security.txt (RFC 9116); `contact` is a mailto: or https: URL, expiring a year after the build. */
export function securityTxt(origin: string, contact: string, now: Date): string {
  const expires = new Date(now.getTime() + 365 * 86_400_000).toISOString().replace(/\.\d{3}Z$/, 'Z');
  return [
    `Contact: ${contact}`,
    `Expires: ${expires}`,
    'Preferred-Languages: fa, en',
    `Canonical: ${origin}/.well-known/security.txt`,
    '',
  ].join('\n');
}
