import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

// KAN-176 (D-159): k6 load scenarios for the public site. There is no staging yet, so CI only proves the
// scripts are valid (`k6 inspect`) and run once against the stand-in mock; real numbers = release gate (D-161).
const root = path.resolve(__dirname, '..');
const read = (f: string) => readFileSync(path.join(root, f), 'utf8');

interface Step {
  name?: string;
  uses?: string;
  run?: string;
  if?: string;
  with?: Record<string, unknown>;
  env?: Record<string, unknown>;
}
interface Job {
  needs?: string | string[];
  if?: string;
  strategy?: { matrix?: Record<string, unknown> };
  steps: Step[];
}
interface Workflow {
  on: Record<string, unknown>;
  jobs: Record<string, Job>;
}
const wf = (f: string) => parse(read(f)) as Workflow;
const runs = (j: Job) => j.steps.map((s) => s.run ?? '').join('\n');

const SCENARIOS = ['search', 'restaurants', 'place-order', 'login', 'panel-orders'];
const siteFiles = () =>
  readdirSync(path.join(root, 'perf/site'), { recursive: true })
    .map(String)
    .filter((f) => f.endsWith('.js'))
    .map((f) => `perf/site/${f.replace(/\\/g, '/')}`);

describe('site k6 scenarios (perf/site)', () => {
  it('has one script per scenario, each under the shared site options', () => {
    for (const s of SCENARIOS) {
      const f = `perf/site/${s}.js`;
      expect(existsSync(path.join(root, f)), f).toBe(true);
      expect(read(f), f).toMatch(/export const options = siteOptions\(/);
      expect(read(f), f).toMatch(/export default function/);
    }
  });

  it('ramps 0 → 50 → 200 → 0 VUs with p95 < 500 ms and < 1% errors', () => {
    const lib = read('perf/site/lib/site.js');
    expect(lib).toContain("executor: 'ramping-vus'");
    expect(lib).toMatch(/startVUs: 0/);
    expect(lib).toMatch(/target: 50\b/);
    expect(lib).toMatch(/target: 200\b/);
    expect(lib).toMatch(/target: 0\b/);
    expect(lib).toContain("http_req_duration: ['p(95)<500']");
    expect(lib).toContain("http_req_failed: ['rate<0.01']");
  });

  it('uses the web cookie session: X-CSRF-Token from dk_csrf on writes (D-150)', () => {
    const lib = read('perf/site/lib/site.js');
    expect(lib).toContain('dk_csrf');
    expect(lib).toContain('X-CSRF-Token');
    expect(lib).not.toMatch(/Authorization/);
  });

  it('takes the target and accounts from env only: no staging address, phone or code in code', () => {
    for (const f of siteFiles()) {
      const src = read(f);
      for (const url of src.match(/https?:\/\/[^\s'"`]+/g) ?? []) {
        expect(url, `${f}: ${url}`).toMatch(/^http:\/\/127\.0\.0\.1[:/]/);
      }
    }
    const lib = read('perf/site/lib/site.js');
    for (const v of ['K6_BASE_URL', 'K6_CUSTOMER_PHONE', 'K6_RESTAURANT_PHONE', 'K6_OTP_CODE'])
      expect(lib, v).toContain(`__ENV.${v}`);
    // The mock's test accounts are only a fallback when no target is given (local smoke).
    expect(lib).toMatch(/const MOCK = !__ENV\.K6_BASE_URL/);
  });

  it('places orders with an Idempotency-Key, cash only (no gateway on a load run)', () => {
    const src = read('perf/site/place-order.js');
    expect(src).toContain('/checkout/quote');
    expect(src).toContain('Idempotency-Key');
    expect(src).toContain("payMethod: 'cash'");
  });

  it('the stand-in mock answers the site endpoints with a cookie session and checks CSRF', () => {
    const mock = read('perf/backend/mock-server.mjs');
    for (const p of ['/auth/otp/verify', '/r/auth/otp/verify', '/search', '/restaurants', '/checkout/quote'])
      expect(mock, p).toContain(p.replace(/\//g, '\\/'));
    expect(mock).toContain('dk_csrf');
    expect(mock).toContain('CSRF_FAILED');
  });
});

describe('CI: every site scenario is inspected and smoke-run once on the mock', () => {
  const ci = () => wf('.github/workflows/ci.yml');
  it('has a k6-site job running k6 inspect and a 1-VU / 1-iteration run per script', () => {
    const job = ci().jobs['k6-site'];
    expect(job).toBeDefined();
    expect(job.steps.map((s) => s.uses)).toContain('grafana/setup-k6-action@v1');
    const r = runs(job);
    expect(r).toContain('node perf/backend/mock-server.mjs');
    expect(r).toMatch(/for f in perf\/site\/\*\.js/);
    expect(r).toContain('k6 inspect "$f"');
    expect(r).toContain('k6 run --vus 1 --iterations 1');
  });
});

describe('the real load run (.github/workflows/k6-site.yml)', () => {
  const w = () => wf('.github/workflows/k6-site.yml');
  it('runs on demand and on a schedule, never on pull requests', () => {
    expect(w().on).toHaveProperty('workflow_dispatch');
    expect(w().on).toHaveProperty('schedule');
    expect(w().on).not.toHaveProperty('pull_request');
    expect(w().on).not.toHaveProperty('push');
  });
  it('reads the target and accounts from secrets and keeps the summary as an artifact', () => {
    const text = read('.github/workflows/k6-site.yml');
    for (const s of ['K6_BASE_URL', 'K6_CUSTOMER_PHONE', 'K6_RESTAURANT_PHONE', 'K6_OTP_CODE'])
      expect(text, s).toContain(`secrets.${s}`);
    expect(text).toContain('actions/upload-artifact@v5');
    expect(text).toContain('--summary-export');
  });
  it('without a staging target says «اجرا نشد» and never runs against the mock', () => {
    const text = read('.github/workflows/k6-site.yml');
    expect(text).toContain('اجرا نشد');
    expect(text).not.toContain('mock-server');
    const job = Object.values(w().jobs)[0];
    expect(JSON.stringify(job.strategy?.matrix)).toContain('panel-orders');
  });
});
