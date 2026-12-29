import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  fallbackShell,
  fileOf,
  isSitePath,
  prerenderPages,
  routeRegexes,
  withGoogleVerification,
  withHead,
} from './prerender';
import { buildHead } from './head';
import { BRAND } from '@/brand';

// KAN-242: static public pages are served with their own head; unknown paths are real 404s.
const root = path.resolve(import.meta.dirname, '../../..');
const shell = readFileSync(path.join(root, 'site.html'), 'utf8');
const ORIGIN = 'https://loghmechiapp.ir';
const count = (html: string, re: RegExp) => (html.match(re) ?? []).length;

describe('prerender', () => {
  it('writes one copy of each head tag into the shell', () => {
    const html = withHead(shell, buildHead({ name: 'about', params: {}, query: {} }, ORIGIN));
    expect(html).toContain(`<title>درباره‌ی ما | ${BRAND.name}</title>`);
    expect(html).toContain(`<link rel="canonical" href="${ORIGIN}/about" />`);
    expect(html).toContain('<meta name="robots" content="index, follow" />');
    expect(html).toContain(`<meta property="og:url" content="${ORIGIN}/about" />`);
    expect(count(html, /<meta name="description"/g)).toBe(1);
    expect(count(html, /property="og:title"/g)).toBe(1);
    expect(count(html, /rel="canonical"/g)).toBe(1);
    expect(count(html, /application\/ld\+json/g)).toBe(1);
    // the body and the app entry are untouched
    expect(html).toContain('<div id="root"></div>');
    expect(html).toContain('src="/src/site/main.tsx"');
  });

  it('home carries Organization and WebSite; every static indexed page gets a file', () => {
    const pages = prerenderPages(shell, ORIGIN, false);
    expect(pages.map((p) => p.fileName)).toEqual(
      expect.arrayContaining(['index.html', 'about.html', 'faq.html']),
    );
    const home = pages.find((p) => p.fileName === 'index.html')!.source;
    expect(home).toContain('"@type":"Organization"');
    expect(home).toContain('"@type":"WebSite"');
    expect(new Set(pages.map((p) => p.source.match(/<title>(.*)<\/title>/)![1])).size).toBe(pages.length);
  });

  it('the Search Console tag is on every page, from the token or the whole tag', () => {
    const token = 'x'.repeat(43);
    const tag = `<meta name="google-site-verification" content="${token}" />`;
    for (const value of [token, ` ${tag} `]) {
      const html = withGoogleVerification(shell, value);
      for (const p of prerenderPages(html, ORIGIN, false)) expect(p.source, p.fileName).toContain(tag);
      expect(fallbackShell(html, ORIGIN, false)).toContain(tag);
    }
    expect(withGoogleVerification(shell, '')).toBe(shell);
    expect(withGoogleVerification(shell, undefined)).toBe(shell);
    expect(() => withGoogleVerification(shell, '"><script>')).toThrow('Search Console');
  });

  it('a demo build prerenders noindex pages', () => {
    for (const p of prerenderPages(shell, ORIGIN, true))
      expect(p.source, p.fileName).toContain('<meta name="robots" content="noindex, nofollow" />');
  });

  it('the fallback shell has no canonical or og:url, so dynamic pages never point at home', () => {
    const html = fallbackShell(shell, ORIGIN, false);
    expect(html).not.toContain('rel="canonical"');
    expect(html).not.toContain('og:url');
    expect(html).not.toContain('name="robots"');
    expect(html).toContain(`<title>${BRAND.name}</title>`);
    expect(html).toContain('og:image');
    expect(fallbackShell(shell, ORIGIN, true)).toContain(
      '<meta name="robots" content="noindex, nofollow" />',
    );
  });

  it('escapes attribute values', () => {
    const head = buildHead({ name: 'about', params: {}, query: {} }, ORIGIN, {
      title: '"><script>x</script>',
    });
    const html = withHead(shell, head);
    expect(html).not.toContain('"><script>x');
    expect(html).toContain('&quot;&gt;&lt;script&gt;');
  });

  it('file names', () => {
    expect(fileOf('/')).toBe('index.html');
    expect(fileOf('/about')).toBe('about.html');
  });
});

describe('known paths (real 404 for the rest)', () => {
  it('every route pattern is a site path; anything else is not', () => {
    for (const p of [
      '/',
      '/restaurants',
      '/r/naghsh',
      '/r/naghsh/info',
      '/orders/12/paid',
      '/panel/menu/f1',
      '/about/',
    ])
      expect(isSitePath(p), p).toBe(true);
    for (const p of ['/restaurants/some-place', '/no-such-page', '/r', '/r/a/b', '/about/x'])
      expect(isSitePath(p), p).toBe(false);
  });

  it('the nginx config lists the same route patterns', () => {
    const conf = readFileSync(path.join(root, 'docker/nginx.site.conf'), 'utf8');
    for (const re of routeRegexes()) expect(conf, re).toContain(`"~${re}" 1;`);
  });
});
