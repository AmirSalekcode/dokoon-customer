// Renders docker/nginx.site.conf for the site image (KAN-127): the CSP connect-src allows only 'self' plus the
// origin of VITE_API_BASE_URL — the same public build value the bundle is built with, so image and bundle agree.
//   node scripts/site-nginx.mjs <template> <out>      (reads VITE_API_BASE_URL from the environment)
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PLACEHOLDER = '__API_ORIGIN__';

/** Origin of an http(s) API URL; '' when the API is same-origin (empty or a path). Anything else throws. */
export function apiOrigin(base) {
  if (!base || base.startsWith('/')) return '';
  const url = new URL(base);
  if (url.protocol !== 'https:' && url.protocol !== 'http:')
    throw new Error(`VITE_API_BASE_URL must be http(s), got ${url.protocol}`);
  return url.origin;
}

/** Replaces the connect-src placeholder with ` <origin>` (or nothing for a same-origin API). */
export function renderSiteNginx(template, base) {
  if (!template.includes(PLACEHOLDER)) throw new Error(`nginx template has no ${PLACEHOLDER} placeholder`);
  const origin = apiOrigin(base);
  return template.replaceAll(PLACEHOLDER, origin ? ` ${origin}` : '');
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  const [template, out] = process.argv.slice(2);
  if (!template || !out) {
    console.error('usage: node scripts/site-nginx.mjs <template> <out>');
    process.exit(1);
  }
  const base = process.env.VITE_API_BASE_URL;
  writeFileSync(out, renderSiteNginx(readFileSync(template, 'utf8'), base));
  console.log(`site nginx: connect-src 'self' ${apiOrigin(base) || '(same-origin API)'}`);
}
