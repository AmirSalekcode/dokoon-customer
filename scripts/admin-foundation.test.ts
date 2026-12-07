import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

// KAN-207: the admin panel is built, tested and shipped like the other apps (D-197).
const root = path.resolve(__dirname, '..');
const read = (f: string) => readFileSync(path.join(root, f), 'utf8');

describe('nginx config of the admin panel (docker/nginx.admin.conf)', () => {
  const conf = () => read('docker/nginx.admin.conf');

  it('serves the admin shell for every path and is never cached or indexed', () => {
    expect(conf()).toMatch(/index admin\.html;/);
    expect(conf()).toMatch(/try_files \$uri \$uri\/ \/admin\.html;/);
    expect(conf()).toMatch(/location = \/healthz/);
    expect(conf()).toContain('add_header X-Robots-Tag "noindex, nofollow" always;');
  });

  it('sends the security headers', () => {
    for (const h of [
      'X-Content-Type-Options "nosniff"',
      'X-Frame-Options "DENY"',
      'Referrer-Policy "no-referrer"',
      'Permissions-Policy "',
      'Strict-Transport-Security "max-age=31536000"',
      'Content-Security-Policy "',
    ])
      expect(conf(), h).toContain(`add_header ${h}`);
  });

  it('has no add_header inside a location, which would drop the server-level headers', () => {
    for (const loc of conf()
      .split(/\n\s*location /)
      .slice(1))
      expect(loc).not.toContain('add_header');
  });

  it('has a strict CSP', () => {
    const csp = conf().match(/Content-Security-Policy "([^"]+)"/)![1];
    expect(csp).toContain("default-src 'self'");
    expect(csp).toMatch(/script-src 'self';/);
    expect(csp).not.toMatch(/unsafe-/);
    expect(csp).toContain("connect-src 'self'${SITE_CSP_CONNECT};");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("base-uri 'self'");
  });
});

describe('admin build and delivery', () => {
  it('is a light RTL shell that is not indexed and has no inline script', () => {
    const html = read('admin.html');
    expect(html).toContain('<html lang="fa" dir="rtl" data-app="admin">');
    expect(html).toContain('<meta name="robots" content="noindex, nofollow"');
    expect(html).not.toMatch(/<script>/);
  });

  it('has its npm scripts', () => {
    const { scripts } = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
    for (const s of ['dev:admin', 'build:admin', 'build:admin:mock', 'e2e:admin'])
      expect(scripts[s], s).toContain('admin');
  });

  it('Dockerfile builds APP=admin', () => {
    expect(read('Dockerfile')).toMatch(
      /admin\) cfg=vite\.admin\.config\.ts; conf=docker\/nginx\.admin\.conf/,
    );
  });

  it('CI builds, scans and runs the admin e2e; CD publishes its image', () => {
    const ci = parse(read('.github/workflows/ci.yml')) as { jobs: Record<string, unknown> };
    expect(JSON.stringify(ci.jobs['e2e-admin'])).toContain('npm run e2e:admin');
    expect(JSON.stringify(ci.jobs.quality)).toContain('npm run build:admin');
    expect(JSON.stringify(ci.jobs.quality)).toContain('npm run secrets:scan:dist-admin');
    expect(read('.github/workflows/cd.yml')).toMatch(/- app: admin\s+image: admin/);
  });

  it('.env.example lists the admin key without a value', () => {
    expect(read('.env.example')).toMatch(/^VITE_ADMIN_API_BASE_URL=$/m);
  });
});
