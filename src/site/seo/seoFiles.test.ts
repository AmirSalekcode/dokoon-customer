import { describe, expect, it } from 'vitest';
import { ROUTES, type RouteName } from '../router/routes';
import { PAGE_META } from './pageMeta';
import {
  pageEntries,
  privatePrefixes,
  restaurantEntries,
  robotsTxt,
  securityTxt,
  sitemapIndex,
  urlset,
} from './seoFiles';

// KAN-241: robots.txt, the sitemaps and security.txt are written at build time on the build's origin.
const ORIGIN = 'https://staging.loghmechiapp.ir';
const names = Object.keys(ROUTES) as RouteName[];
const locs = (xml: string) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

describe('robots.txt', () => {
  it('blocks every private path, never an indexed page, and points at the sitemap on the origin', () => {
    const txt = robotsTxt(ORIGIN, false);
    expect(txt).toMatch(/^User-agent: \*$/m);
    for (const p of [
      '/panel',
      '/cart',
      '/checkout',
      '/orders',
      '/account',
      '/login',
      '/setup',
      '/search',
      '/pay/gateway',
      '/pay/return',
    ])
      expect(txt, p).toMatch(new RegExp(`^Disallow: ${p}$`, 'm'));
    expect(txt).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);
    for (const n of names.filter((x) => PAGE_META[x].index)) {
      const path = ROUTES[n].path;
      for (const p of privatePrefixes())
        expect(path === p || path.startsWith(`${p}/`), `${n} under ${p}`).toBe(false);
    }
  });

  it('a demo build blocks everything', () => {
    const txt = robotsTxt(ORIGIN, true);
    expect(txt).toMatch(/^Disallow: \/$/m);
    expect(txt).not.toContain('Sitemap:');
  });
});

describe('sitemaps', () => {
  it('the index lists the pages and restaurants sitemaps on the origin', () => {
    expect(locs(sitemapIndex(ORIGIN))).toEqual([
      `${ORIGIN}/sitemap-pages.xml`,
      `${ORIGIN}/sitemap-restaurants.xml`,
    ]);
  });

  it('the index leaves the restaurants sitemap out while it is empty', () => {
    expect(locs(sitemapIndex(ORIGIN, false))).toEqual([`${ORIGIN}/sitemap-pages.xml`]);
  });

  it('the pages sitemap holds exactly the indexed pages without parameters', () => {
    const urls = locs(urlset(ORIGIN, pageEntries()));
    expect(urls.length).toBeGreaterThan(5);
    const indexed = names.filter((n) => PAGE_META[n].index && !ROUTES[n].path.includes(':'));
    expect(urls).toEqual(indexed.map((n) => ORIGIN + ROUTES[n].path));
  });

  it('restaurants come from data, once each, with lastmod when the data has it', () => {
    const entries = restaurantEntries([
      { id: 'naghsh', updatedAt: '2026-12-01T10:00:00Z' },
      { id: 'naghsh' },
      { id: '' },
      { id: 'a b' },
    ]);
    expect(entries).toEqual([
      { path: '/r/naghsh', lastmod: '2026-12-01T10:00:00Z' },
      { path: '/r/a%20b', lastmod: undefined },
    ]);
    const xml = urlset(ORIGIN, entries);
    expect(xml).toContain(`<url><loc>${ORIGIN}/r/naghsh</loc><lastmod>2026-12-01T10:00:00Z</lastmod></url>`);
  });

  it('escapes XML', () => {
    expect(urlset(ORIGIN, [{ path: '/r/a&b<c' }])).toContain('/r/a&amp;b&lt;c');
  });
});

describe('security.txt', () => {
  it('has a contact, an expiry a year out and its canonical URL', () => {
    const txt = securityTxt(ORIGIN, 'mailto:security@example.test', new Date('2026-12-08T00:00:00Z'));
    expect(txt).toContain('Contact: mailto:security@example.test');
    expect(txt).toContain('Expires: 2027-12-08T00:00:00Z');
    expect(txt).toContain(`Canonical: ${ORIGIN}/.well-known/security.txt`);
  });
});
