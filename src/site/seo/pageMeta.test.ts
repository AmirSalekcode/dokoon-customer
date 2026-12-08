import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROUTES, type RouteName } from '../router/routes';
import { DEFAULT_ORIGIN, PAGE_META, readOrigin, SITE_ORIGIN, sitemapPaths } from './pageMeta';

// KAN-179 (S13.3): every page has a title; only public pages are indexed; robots.txt and sitemap.xml agree.
const root = path.resolve(import.meta.dirname, '../../..');
const read = (f: string) => readFileSync(path.join(root, f), 'utf8');
const names = Object.keys(ROUTES) as RouteName[];

describe('page meta', () => {
  it.each(names)('%s has a Persian title', (name) => {
    expect(PAGE_META[name].title).toMatch(/[؀-ۿ]/);
  });

  it('indexes public pages only: never the panel, an account page, the cart, sign-in or payment', () => {
    for (const name of names) {
      if (PAGE_META[name].index) expect(ROUTES[name].auth, name).toBe('public');
    }
    for (const name of ['cart', 'login', 'otp', 'setup', 'rolemis', 'noowner', 'search'] as const) {
      expect(PAGE_META[name].index, name).toBe(false);
    }
  });

  it('every indexed page has its own description', () => {
    const indexed = names.filter((n) => PAGE_META[n].index);
    for (const n of indexed) expect(PAGE_META[n].description, n).toBeTruthy();
    expect(new Set(indexed.map((n) => PAGE_META[n].description)).size).toBe(indexed.length);
  });

  it('the origin comes from the build, only when it is a plain http(s) origin', () => {
    expect(readOrigin('https://staging.dokoonapp.ir/')).toBe('https://staging.dokoonapp.ir');
    expect(readOrigin(' http://127.0.0.1:5180/x ')).toBe('http://127.0.0.1:5180');
    for (const bad of ['', undefined, 'javascript:alert(1)', '//evil.test', '/path', 'ftp://x.test'])
      expect(readOrigin(bad)).toBe(DEFAULT_ORIGIN);
  });
});

describe('site.html share preview', () => {
  it('has OpenGraph tags in Persian on the site domain', () => {
    const html = read('site.html');
    expect(html).toContain('<meta property="og:site_name" content="دکون" />');
    expect(html).toContain('<meta property="og:locale" content="fa_IR" />');
    expect(html).toMatch(/<meta property="og:title" content="[^"]*دکون[^"]*" \/>/);
    expect(html).toMatch(/property="og:description"\s+content="[^"]+"/);
    expect(html).toContain(`<meta property="og:url" content="${SITE_ORIGIN}/" />`);
  });
});

describe('robots.txt and sitemap.xml (public-site/)', () => {
  const robots = read('public-site/robots.txt');
  const sitemap = read('public-site/sitemap.xml');
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

  it('robots.txt keeps crawlers out of the panel and points at the sitemap', () => {
    expect(robots).toMatch(/^User-agent: \*$/m);
    expect(robots).toMatch(/^Disallow: \/panel$/m);
    expect(robots).toContain(`Sitemap: ${SITE_ORIGIN}/sitemap.xml`);
  });

  it('the sitemap lists exactly the indexed pages without parameters, on the site domain', () => {
    expect(urls).toEqual(sitemapPaths().map((p) => `${SITE_ORIGIN}${p}`));
    expect(urls.length).toBeGreaterThan(5);
    for (const u of urls) {
      expect(u.startsWith('https://dokoonapp.ir/')).toBe(true);
      expect(new URL(u).pathname).not.toMatch(/\/panel|\/account|\/orders|\/cart|\/checkout|\/login|:/);
    }
  });
});
