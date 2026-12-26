import { expect, test } from '@playwright/test';
import { BRAND } from '../src/brand/index';

// KAN-241: robots.txt, the sitemaps, security.txt, favicons and the manifest are served by the build.
const PRIVATE = [
  '/cart',
  '/checkout',
  '/orders',
  '/account',
  '/login',
  '/setup',
  '/panel',
  '/search',
  '/pay/return',
];
const locs = (xml: string) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

test('robots.txt keeps crawlers out of private pages and points at the sitemap', async ({ request }) => {
  const res = await request.get('/robots.txt');
  expect(res.status()).toBe(200);
  const txt = await res.text();
  for (const p of PRIVATE) {
    const prefix = p.split('/').slice(0, 2).join('/');
    expect(txt, p).toMatch(new RegExp(`^Disallow: ${prefix.replace('/', '\\/')}`, 'm'));
  }
  expect(txt).toMatch(/^Sitemap: https?:\/\/[^\s]+\/sitemap\.xml$/m);
  expect(txt).not.toMatch(/^Disallow: \/$/m);
});

test('every sitemap URL resolves to an indexable page with that canonical; no private page is listed', async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const index = await (await request.get('/sitemap.xml')).text();
  const children = locs(index);
  expect(children.map((u) => new URL(u).pathname)).toEqual([
    '/sitemap-pages.xml',
    '/sitemap-restaurants.xml',
  ]);
  const urls: string[] = [];
  for (const child of children) {
    const res = await request.get(new URL(child).pathname);
    expect(res.status(), child).toBe(200);
    urls.push(...locs(await res.text()));
  }
  expect(urls.some((u) => new URL(u).pathname.startsWith('/r/'))).toBe(true);
  for (const url of urls) {
    const { pathname, search } = new URL(url);
    expect(
      PRIVATE.some((p) => pathname === p || pathname.startsWith(`${p}/`)),
      url,
    ).toBe(false);
    const res = await page.goto(pathname + search);
    expect(res?.status(), url).toBe(200);
    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.locator('link[rel="canonical"]'), url).toHaveAttribute('href', url);
    await expect(page.locator('meta[name="robots"]'), url).toHaveAttribute('content', 'index, follow');
  }
});

test('security.txt, favicons and the manifest icons are served', async ({ request }) => {
  const sec = await request.get('/.well-known/security.txt');
  expect(sec.status()).toBe(200);
  const txt = await sec.text();
  expect(txt).toMatch(/^Contact: (mailto:|https:)/m);
  expect(txt).toMatch(/^Expires: \d{4}-\d{2}-\d{2}T/m);

  for (const icon of [
    '/favicon.ico',
    '/icons/favicon-16.png',
    '/icons/favicon-32.png',
    '/icons/icon.svg',
    '/og-image.png',
  ]) {
    const res = await request.get(icon);
    expect(res.status(), icon).toBe(200);
    expect(res.headers()['content-type'], icon).toMatch(/image\//);
  }

  const manifest = (await (await request.get('/manifest.webmanifest')).json()) as {
    name: string;
    lang: string;
    icons: { src: string; sizes: string }[];
  };
  expect(manifest).toMatchObject({ name: BRAND.name, lang: 'fa' });
  expect(manifest.icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
  for (const i of manifest.icons) expect((await request.get(`/${i.src}`)).status(), i.src).toBe(200);
});

// KAN-242: crawlers without JavaScript and link previews read the HTML the server sends.
const HTML = { headers: { Accept: 'text/html' } };

test('static public pages are prerendered with their own head', async ({ request }) => {
  const about = await (await request.get('/about', HTML)).text();
  expect(about).toContain(`<title>درباره‌ی ما | ${BRAND.name}</title>`);
  expect(about).toMatch(/<link rel="canonical" href="https?:\/\/[^"]+\/about" \/>/);
  expect(about).toMatch(
    new RegExp(String.raw`<meta property="og:title" content="درباره‌ی ما \| ${BRAND.name}" />`),
  );
  expect(about).toContain('"@type":"BreadcrumbList"');
  const home = await (await request.get('/', HTML)).text();
  expect(home).toContain('"@type":"Organization"');
  expect(home).toContain('"@type":"WebSite"');
});

test('a dynamic page gets the generic shell, an unknown path a real 404', async ({ page, request }) => {
  const rest = await request.get('/r/naghsh', HTML);
  expect(rest.status()).toBe(200);
  const shell = await rest.text();
  expect(shell).toContain('data-app="site"');
  expect(shell).not.toContain('rel="canonical"');
  expect(shell).not.toContain('og:url');

  const missing = await request.get('/restaurants/some-place', HTML);
  expect(missing.status()).toBe(404);
  expect(await missing.text()).toContain('data-app="site"');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  const res = await page.goto('/no-such-page');
  expect(res?.status()).toBe(404);
  await expect(page).toHaveTitle(`صفحه پیدا نشد | ${BRAND.name}`);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
});
