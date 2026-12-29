/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';
import { readFileSync } from 'node:fs';
import { brandHtml } from './scripts/brand/vite-brand-html';
import { backendProxy } from './scripts/backend/dev-proxy';
import { APP_NAME } from './src/brand/index';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    brandHtml(),
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      manifest: {
        id: '/',
        name: `${APP_NAME.customer} — سفارش غذا`,
        short_name: APP_NAME.customer,
        description: 'سفارش آنلاین غذا از رستوران‌های شهر شما',
        lang: 'fa',
        dir: 'rtl',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        // Manifest colors must be literal; they mirror --bg (light) and --primary tokens.
        background_color: '#FBF0E6',
        theme_color: '#E4501E',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ttf,woff2}'],
        navigateFallback: '/index.html',
        // API is network-only: never serve stale prices/orders from cache.
        navigateFallbackDenylist: [/^\/api\//, /^\/mockServiceWorker\.js$/],
        // The map (over 1 MB) is downloaded only when it is opened.
        globIgnores: ['assets/*maplibre*', 'mockServiceWorker.js'],
      },
      devOptions: { enabled: false },
    }),
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  // Own cache: several apps can run side by side without spoiling each other's prepared packages.
  cacheDir: 'node_modules/.vite-customer',
  server: { port: 5173, strictPort: true, proxy: backendProxy('customer') },
  preview: { port: 4173, strictPort: true, proxy: backendProxy('customer') },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
    css: false,
  },
});
