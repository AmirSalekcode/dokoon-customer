import { defineConfig, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';
import { readFileSync } from 'node:fs';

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

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  publicDir: 'public-site',
  plugins: [
    siteShell(),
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
