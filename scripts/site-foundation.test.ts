import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// KAN-126 (S0.2): the public website is the fourth entry in this repo (site.html + src/site/).
const root = path.resolve(__dirname, '..');
const read = (f: string) => readFileSync(path.join(root, f), 'utf8');
const exists = (f: string) => existsSync(path.join(root, f));

describe('site entry (site.html)', () => {
  const html = () => read('site.html');

  it('is Persian, RTL and marked as the site', () => {
    expect(html()).toMatch(/<html lang="fa" dir="rtl" data-app="site">/);
  });

  it('has no dark theme: no pre-paint dk-theme script', () => {
    expect(html()).not.toContain('dk-theme');
    expect(html()).not.toContain('data-theme');
  });

  it('is a public page that search engines may index', () => {
    expect(html()).not.toMatch(/name="robots"/);
    // robots.txt and the sitemaps are written at build time on the build's origin (KAN-241, seoFiles.ts).
    expect(exists('public-site/robots.txt')).toBe(false);
    expect(read('vite.site.config.ts')).toContain('siteSeo()');
  });

  it('boots src/site/main.tsx with its title and the customer brand icons (same mark)', () => {
    expect(html()).toContain('src="/src/site/main.tsx"');
    expect(html()).toContain('<title>%BRAND_NAME%</title>');
    for (const f of [
      'icon.svg',
      'icon-192.png',
      'icon-512.png',
      'icon-maskable-512.png',
      'apple-touch-icon.png',
    ]) {
      expect(exists(`public-site/icons/${f}`), f).toBe(true);
      // A copy of public/icons: regenerate the customer icons → copy them here again.
      expect(
        readFileSync(path.join(root, `public-site/icons/${f}`)).equals(
          readFileSync(path.join(root, `public/icons/${f}`)),
        ),
        f,
      ).toBe(true);
    }
  });

  it('runs no inline script (strict CSP)', () => {
    expect(html().match(/<script\b[^>]*>/g)).toEqual(['<script type="module" src="/src/site/main.tsx">']);
  });
});

describe('vite.site.config.ts', () => {
  const cfg = () => read('vite.site.config.ts');

  it('builds site.html into dist-site with its own public dir and ports', () => {
    expect(cfg()).toMatch(/outDir: 'dist-site'/);
    expect(cfg()).toMatch(/publicDir: 'public-site'/);
    expect(cfg()).toMatch(/input: .*site\.html/);
    expect(cfg()).toMatch(/server: \{ port: 5179/);
    expect(cfg()).toMatch(/preview: \{ port: 4179/);
  });

  it('has a separate PWA manifest named after the brand', () => {
    expect(cfg()).toContain('name: APP_NAME.site');
    expect(cfg()).toContain("navigateFallback: '/site.html'");
  });

  it('npm scripts for dev, mock, build and e2e exist', () => {
    const { scripts } = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
    expect(scripts['dev:site']).toBe('vite --config vite.site.config.ts');
    expect(scripts['dev:site:mock']).toBe('vite --config vite.site.config.ts --mode mock');
    expect(scripts['build:site']).toBe('tsc -b && vite build --config vite.site.config.ts');
    expect(scripts['build:site:mock']).toBe('tsc -b && vite build --config vite.site.config.ts --mode mock');
    expect(scripts['e2e:site']).toBe('playwright test --config playwright.site.config.ts');
  });

  it('runs its E2E on 127.0.0.1 only', () => {
    const pw = read('playwright.site.config.ts');
    expect(pw).toContain("testDir: './e2e-site'");
    // The port can move (SITE_E2E_PORT, KAN-177); the host is always the loopback address.
    expect(pw).toContain('const baseURL = `http://127.0.0.1:${port}`;');
    expect(pw).toContain('process.env.SITE_E2E_PORT ?? 5180');
    expect(pw).toContain('--host 127.0.0.1');
    expect(pw).not.toContain('localhost');
  });

  it('dist-site is never committed, linted nor sent to the Docker build context', () => {
    expect(read('.gitignore')).toMatch(/^dist-site\/$/m);
    expect(read('.dockerignore')).toMatch(/^dist-site$/m);
    expect(read('.prettierignore')).toMatch(/^dist-site$/m);
    expect(read('eslint.config.js')).toContain("'dist-site'");
  });

  it('the site configs and E2E folder are type-checked', () => {
    const node = read('tsconfig.node.json');
    for (const f of ['vite.site.config.ts', 'playwright.site.config.ts', 'e2e-site'])
      expect(node).toContain(`"${f}"`);
  });
});
