import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { apiOrigin } from './site-nginx.mjs';

const root = path.resolve(import.meta.dirname, '..');
const conf = readFileSync(path.join(root, 'docker/nginx.site.conf'), 'utf8');
const envsh = path.join(root, 'docker/15-site-csp.envsh').replaceAll('\\', '/');

// KAN-127: the image's default API origin is the origin of VITE_API_BASE_URL (build env).
describe('apiOrigin', () => {
  it('is empty for no API URL or a same-origin path', () => {
    expect(apiOrigin('')).toBe('');
    expect(apiOrigin(undefined)).toBe('');
    expect(apiOrigin('/api/v1')).toBe('');
  });

  it('keeps only the origin of an http(s) URL', () => {
    expect(apiOrigin('https://api.example.test/v1')).toBe('https://api.example.test');
    expect(apiOrigin('http://127.0.0.1:4020/v1?x=1')).toBe('http://127.0.0.1:4020');
  });

  it('rejects other schemes and header-breaking input', () => {
    for (const bad of [
      'javascript:alert(1)',
      'data:text/html,x',
      'ftp://x.test',
      'not a url',
      'https://a.test"; script-src *',
    ])
      expect(() => apiOrigin(bad), bad).toThrow();
  });
});

// KAN-171: the CSP template (ROADMAP-SITE §5).
describe('docker/nginx.site.conf CSP template', () => {
  const policies = [...conf.matchAll(/add_header Content-Security-Policy "([^"]+)" always;/g)].map(
    (m) => m[1],
  );
  const directives = (p: string) =>
    Object.fromEntries(
      p.split(';').map((d) => {
        const [name, ...values] = d.trim().split(/\s+/);
        return [name, values.join(' ')];
      }),
    );

  it('sends one and the same policy from every location', () => {
    expect(policies.length).toBeGreaterThanOrEqual(6);
    expect(new Set(policies).size).toBe(1);
  });

  it('has no unsafe source and the roadmap directives', () => {
    const p = policies[0];
    expect(p).not.toMatch(/unsafe-|https:(?!\/)|\*/);
    const d = directives(p);
    expect(d['default-src']).toBe("'self'");
    expect(d['script-src']).toBe("'self'");
    expect(d['style-src']).toBe("'self'");
    expect(d['font-src']).toBe("'self'");
    expect(d['img-src']).toBe("'self' data: blob:${SITE_CSP_IMG}");
    expect(d['connect-src']).toBe("'self'${SITE_CSP_CONNECT}");
    expect(d['form-action']).toBe("'self'${SITE_CSP_FORM}");
    expect(d['frame-ancestors']).toBe("'none'");
    expect(d['base-uri']).toBe("'self'");
    expect(d['object-src']).toBe("'none'");
  });

  it('hard-codes no host: only ${SITE_CSP_*} placeholders, rendered at container start', () => {
    expect(conf).not.toContain('__API_ORIGIN__');
    const vars = new Set([...conf.matchAll(/\$\{(\w+)\}/g)].map((m) => m[1]));
    expect([...vars].sort()).toEqual(['SITE_CSP_CONNECT', 'SITE_CSP_FORM', 'SITE_CSP_IMG']);
  });
});

const hasSh = spawnSync('sh', ['-c', 'exit 0']).status === 0;

/** Sources the entrypoint script like the nginx image does and prints its three outputs. */
function runEnvsh(env: Record<string, string>) {
  const r = spawnSync(
    'sh',
    [
      '-c',
      `. "${envsh}" >/dev/null && printf '%s|%s|%s' "$SITE_CSP_CONNECT" "$SITE_CSP_IMG" "$SITE_CSP_FORM"`,
    ],
    { env: { PATH: process.env.PATH ?? '', ...env }, encoding: 'utf8' },
  );
  return { status: r.status, out: r.stdout, err: r.stderr };
}

describe.skipIf(!hasSh)('docker/15-site-csp.envsh (container start)', () => {
  it('renders nothing extra for a same-origin API', () => {
    expect(runEnvsh({})).toMatchObject({ status: 0, out: '||' });
  });

  it('allows the API (+ its websocket form), image, map and payment hosts in the right directives', () => {
    const r = runEnvsh({
      SITE_API_ORIGIN: 'https://api.example.test',
      SITE_IMG_HOSTS: 'https://cdn.example.test https://trustseal.example.test',
      SITE_MAP_HOSTS: 'https://map.example.test https://tiles.example.test:8443',
      SITE_PAYMENT_HOSTS: 'https://pay.example.test',
    });
    expect(r.status).toBe(0);
    const [connect, img, form] = r.out.split('|');
    expect(connect).toBe(
      ' https://api.example.test wss://api.example.test https://map.example.test https://tiles.example.test:8443',
    );
    expect(img).toBe(
      ' https://api.example.test https://cdn.example.test https://trustseal.example.test https://map.example.test https://tiles.example.test:8443',
    );
    expect(form).toBe(' https://pay.example.test');
  });

  it('uses ws:// for a plain-http API (local runs)', () => {
    expect(runEnvsh({ SITE_API_ORIGIN: 'http://127.0.0.1:4020' }).out.split('|')[0]).toBe(
      ' http://127.0.0.1:4020 ws://127.0.0.1:4020',
    );
  });

  it('defaults the API origin to the one recorded at image build', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'csp-'));
    const file = path.join(dir, 'api-origin').replaceAll('\\', '/');
    writeFileSync(file, 'https://api.example.test');
    expect(runEnvsh({ SITE_CSP_DEFAULTS: file }).out.split('|')[0]).toBe(
      ' https://api.example.test wss://api.example.test',
    );
    // An explicit (even empty) SITE_API_ORIGIN wins over the build default.
    expect(runEnvsh({ SITE_CSP_DEFAULTS: file, SITE_API_ORIGIN: '' }).out).toBe('||');
  });

  it.each([
    ['SITE_API_ORIGIN', 'javascript:alert(1)'],
    ['SITE_API_ORIGIN', 'https://api.example.test/v1'],
    ['SITE_IMG_HOSTS', 'https:'],
    ['SITE_IMG_HOSTS', '*'],
    ['SITE_IMG_HOSTS', 'https://*.example.test'],
    ['SITE_MAP_HOSTS', "https://a.test; script-src 'unsafe-inline'"],
    ['SITE_MAP_HOSTS', 'https://a.test"'],
    ['SITE_PAYMENT_HOSTS', 'data:text/html,x'],
    ['SITE_PAYMENT_HOSTS', 'https://a.test:'],
  ])('refuses to start with %s=%s', (name, value) => {
    const r = runEnvsh({ [name]: value });
    expect(r.status).not.toBe(0);
    expect(r.err).toMatch(/site CSP/);
  });
});
