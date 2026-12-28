import { fillBrand } from '../../../scripts/brand/vite-brand-html';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROUTES, type RouteName } from '../router/routes';
import { DEFAULT_ORIGIN, PAGE_META, readOrigin } from './pageMeta';
import { BRAND } from '@/brand';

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
    expect(readOrigin('https://staging.loghmechiapp.ir/')).toBe('https://staging.loghmechiapp.ir');
    expect(readOrigin(' http://127.0.0.1:5180/x ')).toBe('http://127.0.0.1:5180');
    for (const bad of ['', undefined, 'javascript:alert(1)', '//evil.test', '/path', 'ftp://x.test'])
      expect(readOrigin(bad)).toBe(DEFAULT_ORIGIN);
  });
});

describe('site.html share preview', () => {
  it('has OpenGraph tags in Persian on the site domain', () => {
    const html = fillBrand(read('site.html'));
    expect(html).toContain(`<meta property="og:site_name" content="${BRAND.name}" />`);
    expect(html).toContain('<meta property="og:locale" content="fa_IR" />');
    expect(html).toMatch(
      new RegExp(String.raw`<meta property="og:title" content="[^"]*${BRAND.name}[^"]*" />`),
    );
    expect(html).toMatch(/property="og:description"\s+content="[^"]+"/);
    expect(html).toContain(`<meta property="og:url" content="${DEFAULT_ORIGIN}/" />`);
  });
});
