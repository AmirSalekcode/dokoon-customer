import { defineConfig, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { readFileSync } from 'node:fs';
import { brandHtml } from './scripts/brand/vite-brand-html';
import { backendProxy } from './scripts/backend/dev-proxy';

/**
 * Admin panel (admin.dokoon.ir, D-197, KAN-207) — the fifth web entry of this repo, built like the site.
 * Shares src/components, src/lib and design-tokens; its own code lives in src/admin and builds to dist-admin/.
 * Light theme only, no PWA, no Android (D-198). Unit tests run once for every entry from vite.config.ts.
 */
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

const SHELL = '/admin.html';

/** Dev/preview: every page navigation gets admin.html (Vite's own SPA fallback would serve index.html). */
function adminShell(): Plugin {
  const rewrite: Connect.NextHandleFunction = (req, _res, next) => {
    const pathname = (req.url ?? '/').split('?')[0];
    const wantsHtml = (req.headers.accept ?? '').includes('text/html');
    const isPage = req.method === 'GET' && (pathname === '/' || wantsHtml);
    if (isPage && !/\.\w+$/.test(pathname) && !pathname.startsWith('/@')) req.url = SHELL;
    next();
  };
  return {
    name: 'dokoon-admin-shell',
    configureServer: (server) => void server.middlewares.use(rewrite),
    configurePreviewServer: (server) => void server.middlewares.use(rewrite),
  };
}

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  publicDir: 'public-admin',
  plugins: [adminShell(), brandHtml(), react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    outDir: 'dist-admin',
    emptyOutDir: true,
    rollupOptions: { input: fileURLToPath(new URL('./admin.html', import.meta.url)) },
  },
  // Own cache: several apps can run side by side without spoiling each other's prepared packages.
  cacheDir: 'node_modules/.vite-admin',
  server: { port: 5181, strictPort: true, proxy: backendProxy('admin') },
  preview: { port: 4181, strictPort: true, proxy: backendProxy('admin') },
});
