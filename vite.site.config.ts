import { defineConfig, loadEnv, runnerImport, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';
import { readFileSync } from 'node:fs';
import { readOrigin } from './src/site/seo/pageMeta';
import {
  pageEntries,
  restaurantEntries,
  robotsTxt,
  securityTxt,
  sitemapIndex,
  urlset,
} from './src/site/seo/seoFiles';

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

/** Dev/preview: every page navigation gets site.html (Vite's own SPA fallback would serve index.html). */
function siteShell(): Plugin {
  const rewrite: Connect.NextHandleFunction = (req, _res, next) => {
    const url = req.url ?? '/';
    const pathname = url.split('?')[0];
    const wantsHtml = (req.headers.accept ?? '').includes('text/html');
    const isPage = req.method === 'GET' && (pathname === '/' || wantsHtml);
    if (isPage && !/\.\w+$/.test(pathname) && !pathname.startsWith('/@')) req.url = SHELL;
    next();
  };
  return {
    name: 'dokoon-site-shell',
    configureServer: (server) => void server.middlewares.use(rewrite),
    configurePreviewServer: (server) => void server.middlewares.use(rewrite),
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
    transformIndexHtml(html) {
      const own = html.replaceAll('https://dokoonapp.ir', origin());
      return noindex()
        ? own.replace('<head>', '<head>\n    <meta name="robots" content="noindex, nofollow" />')
        : own;
    },
    async generateBundle() {
      const api = env.SITE_SITEMAP_API_URL?.trim();
      const restaurants = api ? await apiRestaurants(api) : mode === 'mock' ? await mockRestaurants() : [];
      if (!api && mode !== 'mock')
        this.warn(
          'SITE_SITEMAP_API_URL is not set: sitemap-restaurants.xml is empty (see contract note 61).',
        );
      const contact = env.SITE_SECURITY_CONTACT?.trim() || 'mailto:security@dokoonapp.ir';
      const files: Record<string, string> = {
        'robots.txt': robotsTxt(origin(), noindex()),
        'sitemap.xml': sitemapIndex(origin()),
        'sitemap-pages.xml': urlset(origin(), pageEntries()),
        'sitemap-restaurants.xml': urlset(origin(), restaurantEntries(restaurants)),
        '.well-known/security.txt': securityTxt(origin(), contact, new Date()),
      };
      for (const [fileName, source] of Object.entries(files))
        this.emitFile({ type: 'asset', fileName, source });
    },
  };
}

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  publicDir: 'public-site',
  plugins: [
    siteShell(),
    siteSeo(),
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      manifest: {
        id: '/',
        name: 'دکون',
        short_name: 'دکون',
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
        globIgnores: ['mockServiceWorker.js', 'og-image.png'],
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
  server: { port: 5179, strictPort: true },
  preview: { port: 4179, strictPort: true },
});
