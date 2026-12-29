import { defineConfig, loadEnv, runnerImport, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';
import { existsSync, readFileSync } from 'node:fs';
import { brandHtml } from './scripts/brand/vite-brand-html';
import { backendProxy } from './scripts/backend/dev-proxy';
import { APP_NAME, BRAND } from './src/brand/index';
import path from 'node:path';
import { readOrigin } from './src/site/seo/pageMeta';
import {
  pageEntries,
  restaurantEntries,
  robotsTxt,
  securityTxt,
  sitemapIndex,
  urlset,
} from './src/site/seo/seoFiles';
import {
  fallbackShell,
  fileOf,
  isSitePath,
  prerenderPages,
  withGoogleVerification,
} from './src/site/seo/prerender';

/**
 * Public website (customer + restaurant owner, KAN-111) — the fourth entry of this repo (KAN-126).
 * Shares src/components, src/lib, src/errors, src/nav, design-tokens and assets/fonts, the customer api/cart/auth
 * modules and the panel public surface (ESLint app-boundaries); its own code lives in src/site and builds to
 * dist-site/. Light theme only (no dark theme on the site).
 * Unit tests run once for every entry from vite.config.ts.
 */
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

const SHELL = '/site.html';

const isPageRequest = (req: Connect.IncomingMessage, pathname: string) => {
  const wantsHtml = (req.headers.accept ?? '').includes('text/html');
  return (
    req.method === 'GET' &&
    (pathname === '/' || wantsHtml) &&
    !/\.\w+$/.test(pathname) &&
    !pathname.startsWith('/@')
  );
};

/**
 * Dev: every page navigation gets site.html (Vite's own SPA fallback would serve index.html).
 * Preview (e2e) behaves like nginx (KAN-242): a prerendered page (`/about` → about.html, `/` → index.html),
 * else the shell for a known route, else the shell with a real 404.
 */
function siteShell(): Plugin {
  const devRewrite: Connect.NextHandleFunction = (req, _res, next) => {
    const pathname = (req.url ?? '/').split('?')[0];
    if (isPageRequest(req, pathname)) req.url = SHELL;
    next();
  };
  return {
    name: 'dokoon-site-shell',
    configureServer: (server) => void server.middlewares.use(devRewrite),
    configurePreviewServer(server) {
      const dir = path.resolve(server.config.root, server.config.build.outDir);
      server.middlewares.use((req, res, next) => {
        const [pathname, query = ''] = (req.url ?? '/').split('?');
        if (!isPageRequest(req, pathname)) return next();
        const own = fileOf(pathname.replace(/\/$/, '') || '/');
        if (existsSync(path.join(dir, own))) {
          req.url = `/${own}${query ? `?${query}` : ''}`;
          return next();
        }
        if (isSitePath(pathname)) {
          req.url = SHELL;
          return next();
        }
        res.statusCode = 404;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(readFileSync(path.join(dir, 'site.html')));
      });
    },
  };
}

type RestaurantRef = { id?: string; updatedAt?: string };

/** Every restaurant of the API (`SITE_SITEMAP_API_URL` = the API base), paged with the list's cursor. */
async function apiRestaurants(base: string): Promise<RestaurantRef[]> {
  const out: RestaurantRef[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 200; page += 1) {
    const url = new URL(`${base.replace(/\/$/, '')}/restaurants`);
    url.searchParams.set('limit', '100');
    if (cursor) url.searchParams.set('cursor', cursor);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`sitemap: GET ${url.pathname} answered ${res.status}`);
    const body = (await res.json()) as { items?: RestaurantRef[]; nextCursor?: string | null };
    out.push(...(body.items ?? []));
    cursor = body.nextCursor ?? null;
    if (!cursor) break;
  }
  return out;
}

/** The mock data's restaurants (demo and e2e builds). */
async function mockRestaurants(): Promise<RestaurantRef[]> {
  const { module } = await runnerImport<{ restaurants: RestaurantRef[] }>('/src/mocks/data.ts', {
    configFile: false,
    logLevel: 'silent',
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  });
  return module.restaurants;
}

/**
 * SEO files of the build (KAN-241): robots.txt, the sitemap index (static pages + restaurants), security.txt,
 * all on `VITE_SITE_ORIGIN`. Restaurants come from the API at `SITE_SITEMAP_API_URL` when it is set, from the
 * mock data in mock builds, otherwise the restaurants sitemap is empty (note 61 proposes a server-side one).
 * `VITE_SITE_NOINDEX=true` (the mock/demo build) writes `Disallow: /` and a noindex meta into the shell.
 */
function siteSeo(): Plugin {
  let env: Record<string, string> = {};
  let mode = 'production';
  const origin = () => readOrigin(env.VITE_SITE_ORIGIN);
  const noindex = () => env.VITE_SITE_NOINDEX?.trim() === 'true';
  return {
    name: 'dokoon-site-seo',
    apply: 'build',
    configResolved(config) {
      mode = config.mode;
      env = { ...loadEnv(config.mode, process.cwd(), ''), ...(process.env as Record<string, string>) };
    },
    // After Vite has written site.html: the static public pages get their own prerendered head (KAN-242) and
    // site.html becomes the generic fallback shell (no canonical, no og:url; noindex in a demo build).
    generateBundle: {
      order: 'post',
      async handler(_options, bundle) {
        const shell = bundle['site.html'];
        if (shell?.type === 'asset') {
          const html = withGoogleVerification(String(shell.source), env.VITE_SITE_GOOGLE_VERIFICATION);
          for (const page of prerenderPages(html, origin(), noindex()))
            this.emitFile({ type: 'asset', fileName: page.fileName, source: page.source });
          shell.source = fallbackShell(html, origin(), noindex());
        }
        const api = env.SITE_SITEMAP_API_URL?.trim();
        const restaurants = api ? await apiRestaurants(api) : mode === 'mock' ? await mockRestaurants() : [];
        if (!api && mode !== 'mock')
          this.warn(
            'SITE_SITEMAP_API_URL is not set: the sitemap has no restaurants (see contract note 61).',
          );
        const contact = env.SITE_SECURITY_CONTACT?.trim() || `mailto:security@${BRAND.domain}`;
        const restaurantUrls = restaurantEntries(restaurants);
        const files: Record<string, string> = {
          'robots.txt': robotsTxt(origin(), noindex()),
          'sitemap.xml': sitemapIndex(origin(), restaurantUrls.length > 0),
          'sitemap-pages.xml': urlset(origin(), pageEntries()),
          'sitemap-restaurants.xml': urlset(origin(), restaurantUrls),
          '.well-known/security.txt': securityTxt(origin(), contact, new Date()),
        };
        for (const [fileName, source] of Object.entries(files))
          this.emitFile({ type: 'asset', fileName, source });
      },
    },
  };
}

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  publicDir: 'public-site',
  plugins: [
    siteShell(),
    siteSeo(),
    brandHtml(),
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      manifest: {
        id: '/',
        name: APP_NAME.site,
        short_name: APP_NAME.site,
        description: 'سفارش آنلاین غذا از رستوران‌های شهر شما',
        lang: 'fa',
        dir: 'rtl',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        // The site is responsive (phone, tablet, desktop).
        orientation: 'any',
        // Manifest colors must be literal; they mirror the --bg and --primary tokens.
        background_color: '#FBF0E6',
        theme_color: '#E4501E',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ttf,woff2,wav}'],
        navigateFallback: '/site.html',
        // API and live socket are network-only: never serve stale prices or orders from cache.
        navigateFallbackDenylist: [/^\/api\//, /^\/mockServiceWorker\.js$/],
        // The share-preview image is for crawlers, not for offline use (KAN-243).
        // The map (over 1 MB) is downloaded only when it is opened.
        globIgnores: ['assets/*maplibre*', 'mockServiceWorker.js', 'og-image.png'],
      },
      devOptions: { enabled: false },
    }),
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    outDir: 'dist-site',
    emptyOutDir: true,
    rollupOptions: { input: fileURLToPath(new URL('./site.html', import.meta.url)) },
  },
  // Own cache: several apps can run side by side without spoiling each other's prepared packages.
  cacheDir: 'node_modules/.vite-site',
  server: { port: 5179, strictPort: true, proxy: backendProxy('site') },
  preview: { port: 4179, strictPort: true, proxy: backendProxy('site') },
});
