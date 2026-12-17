import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

// KAN-127 (S0.3): the public site is built, tested and shipped like the other apps.
const root = path.resolve(__dirname, '..');
const read = (f: string) => readFileSync(path.join(root, f), 'utf8');

const SECURITY_HEADERS = [
  'X-Content-Type-Options "nosniff"',
  'X-Frame-Options "DENY"',
  'Referrer-Policy "strict-origin-when-cross-origin"',
  'Permissions-Policy "',
  'Strict-Transport-Security "max-age=',
  'Content-Security-Policy "',
];

describe('nginx config of the site (docker/nginx.site.conf)', () => {
  const conf = () => read('docker/nginx.site.conf');
  const parts = () => conf().split(/\n\s*location /);
  const csp = () => conf().match(/Content-Security-Policy "([^"]+)"/)![1];

  it('serves prerendered pages, the shell for known routes and a real 404 otherwise (KAN-242); revalidates HTML and SW', () => {
    expect(conf()).toMatch(/index index\.html;/);
    expect(conf()).toMatch(/try_files \$uri \$uri\.html \$uri\/ @spa;/);
    expect(conf()).toMatch(
      /location @spa \{[\s\S]*?error_page 404 \/site\.html;[\s\S]*?return 404;[\s\S]*?rewrite \^ \/site\.html last;/,
    );
    expect(conf()).toMatch(/location \/ \{[\s\S]*?Cache-Control "no-cache"/);
    expect(conf()).toMatch(/location = \/site\.html[\s\S]*?no-cache/);
    expect(conf()).toMatch(/location = \/sw\.js[\s\S]*?no-cache/);
    expect(conf()).toMatch(/location \/assets\/[\s\S]*?immutable/);
    expect(conf()).toMatch(/location = \/healthz/);
  });

  it('sends every security header at server level', () => {
    for (const h of SECURITY_HEADERS) expect(parts()[0], h).toContain(`add_header ${h}`);
  });

  it('repeats every security header in each location that sets its own headers (nginx drops inherited ones)', () => {
    for (const loc of parts()
      .slice(1)
      .filter((l) => l.includes('add_header'))) {
      const name = loc.split('{')[0].trim();
      for (const h of SECURITY_HEADERS) expect(loc, `${name}: ${h}`).toContain(`add_header ${h}`);
    }
  });

  it('has a strict CSP: no inline or eval script, self-hosted fonts, API-only connect-src, no framing', () => {
    expect(csp()).toContain("default-src 'self'");
    expect(csp()).toMatch(/script-src 'self';/);
    expect(csp()).not.toMatch(/unsafe-eval/);
    expect(csp()).toMatch(/font-src 'self';/);
    expect(csp()).toContain("connect-src 'self'${SITE_CSP_CONNECT};");
    expect(csp()).not.toMatch(/unsafe-inline/);
    expect(csp()).toContain("object-src 'none'");
    expect(csp()).toContain("frame-ancestors 'none'");
    expect(csp()).toContain("base-uri 'self'");
  });

  it('every CSP copy is the same policy', () => {
    const all = [...conf().matchAll(/Content-Security-Policy "([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(all).size).toBe(1);
  });

  it('is a public site: no noindex header; HSTS for a year', () => {
    expect(conf()).not.toContain('X-Robots-Tag');
    expect(conf()).toMatch(/Strict-Transport-Security "max-age=31536000"/);
  });
});

describe('site Docker image', () => {
  it('Dockerfile builds the site from APP=site and renders its CSP at container start (KAN-171)', () => {
    const df = read('Dockerfile');
    expect(df).toMatch(/site\) cfg=vite\.site\.config\.ts; conf=docker\/nginx\.site\.conf/);
    // Build only records the default API origin; envsubst renders the template when the container starts.
    expect(df).toMatch(/node scripts\/site-nginx\.mjs site-api-origin/);
    expect(df).toMatch(/\/etc\/nginx\/templates\/site\.conf\.template/);
    expect(df).toMatch(/\/docker-entrypoint\.d\/15-site-csp\.envsh/);
    expect(df).toMatch(/NGINX_ENVSUBST_FILTER=\^SITE_CSP_/);
    expect(df).toMatch(/NGINX_ENVSUBST_OUTPUT_DIR=\/tmp/);
    expect(df).toMatch(/\*\) echo "APP must be customer, panel, courier, site or admin/);
  });

  it('docker-compose has a read-only site service on its own port and image', () => {
    const compose = parse(read('docker-compose.yml')) as {
      services: Record<
        string,
        { build: { args: Record<string, string> }; ports: string[]; image: string; read_only: boolean }
      >;
    };
    const site = compose.services.site;
    expect(site.build.args.APP).toBe('site');
    expect(site.ports).toEqual(['8083:8080']);
    expect(site.image).toBe('dokoon-site:local');
    expect(site.read_only).toBe(true);
  });

  it('Dockerfile and compose hold no real address (only build args / env)', () => {
    for (const f of ['Dockerfile', 'docker-compose.yml'])
      expect(read(f), f).not.toMatch(/https?:\/\/(?!localhost|127\.0\.0\.1)[\w.-]+/);
  });
});

interface Step {
  run?: string;
  uses?: string;
}
interface Job {
  steps: Step[];
  if?: string;
  needs?: string | string[];
  strategy?: { matrix: { include: { app: string; image: string }[] } };
}
const jobs = (f: string) => (parse(read(f)) as { jobs: Record<string, Job> }).jobs;
const runs = (j: Job) => j.steps.map((s) => s.run ?? '').join('\n');

describe('site CI', () => {
  it('quality job builds and scans the site bundle', () => {
    const r = runs(jobs('.github/workflows/ci.yml').quality);
    expect(r).toContain('npm run build:site');
    expect(r).toContain('npm run secrets:scan:dist-site');
    const { scripts } = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
    expect(scripts['secrets:scan:dist-site']).toBe('node scripts/secret-scan.mjs dist-site');
  });

  it('has a site E2E job', () => {
    const job = jobs('.github/workflows/ci.yml')['e2e-site'];
    expect(job).toBeDefined();
    expect(runs(job)).toContain('npx playwright install --with-deps chromium');
    expect(runs(job)).toContain('npm run e2e:site');
  });

  it('docker job builds the site image and checks headers, CSP, SPA fallback, no inline script, non-root', () => {
    const r = runs(jobs('.github/workflows/ci.yml')['docker-perf']);
    expect(r).toMatch(/--build-arg APP=site/);
    expect(r).toMatch(/data-app="site"/);
    expect(r).toContain('Strict-Transport-Security');
    expect(r).toContain("connect-src 'self' https://api.example.test wss://api.example.test;");
    // KAN-171: hosts from env at container start, and a bad host stops the container.
    expect(r).toMatch(/-e SITE_API_ORIGIN=.*-e SITE_PAYMENT_HOSTS=/s);
    expect(r).toContain("form-action 'self' https://pay.example.test");
    expect(r).toMatch(/SITE_IMG_HOSTS=https:\/\/\*\.example\.test.*nginx -t/);
    expect(r).toMatch(/<script>/);
    expect(r).toMatch(/id -u/);
  });
});

describe('site CD', () => {
  it('pushes a separate GHCR image for the site', () => {
    expect(jobs('.github/workflows/cd.yml').image.strategy?.matrix.include).toContainEqual({
      app: 'site',
      image: 'site',
    });
  });

  it('deploys the site to staging on main only, and reports a skip when staging is not configured', () => {
    const job = jobs('.github/workflows/cd.yml')['deploy-site-staging'];
    expect(job).toBeDefined();
    expect(job.if).toContain("github.ref == 'refs/heads/main'");
    expect(job.needs).toBe('image');
    expect(JSON.stringify(job)).toContain('secrets.SITE_STAGING_DEPLOY_HOOK');
    expect(runs(job)).toContain('GITHUB_STEP_SUMMARY');
  });
});
