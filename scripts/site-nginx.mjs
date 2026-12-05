// Site image CSP defaults (KAN-127, KAN-171). The CSP hosts are rendered at CONTAINER START by
// docker/15-site-csp.envsh (envsubst on docker/nginx.site.conf). This script only records, at image build,
// the origin of VITE_API_BASE_URL — the same public value the bundle is built with — as the default for
// SITE_API_ORIGIN, so an image run without extra env still allows exactly the API its bundle calls.
//   node scripts/site-nginx.mjs <out-file>      (reads VITE_API_BASE_URL from the environment)
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Origin of an http(s) API URL; '' when the API is same-origin (empty or a path). Anything else throws. */
export function apiOrigin(base) {
  if (!base || base.startsWith('/')) return '';
  const url = new URL(base);
  if (url.protocol !== 'https:' && url.protocol !== 'http:')
    throw new Error(`VITE_API_BASE_URL must be http(s), got ${url.protocol}`);
  return url.origin;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  const [out] = process.argv.slice(2);
  if (!out) {
    console.error('usage: node scripts/site-nginx.mjs <out-file>');
    process.exit(1);
  }
  const origin = apiOrigin(process.env.VITE_API_BASE_URL);
  writeFileSync(out, origin);
  console.log(`site CSP default SITE_API_ORIGIN: ${origin || '(same-origin API)'}`);
}
