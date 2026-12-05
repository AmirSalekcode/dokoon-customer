import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { SITE_BUDGET_KB, initialChunks, measure } from './check-bundle-budget.mjs';

// KAN-175 (D-159): the site's initial JS must stay ≤ 170 KB gzip; CI fails above it.
const root = path.resolve(__dirname, '..');
const script = path.join(__dirname, 'check-bundle-budget.mjs');
const dirs: string[] = [];

function fixture(files: Record<string, string | Buffer>) {
  const dir = mkdtempSync(path.join(tmpdir(), 'dk-budget-'));
  dirs.push(dir);
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    writeFileSync(path.join(dir, name), text);
  }
  return dir;
}

function run(...args: string[]) {
  try {
    return { code: 0, out: execFileSync('node', [script, ...args], { encoding: 'utf8', stdio: 'pipe' }) };
  } catch (e) {
    const err = e as { status: number; stderr: string; stdout: string };
    return { code: err.status, out: err.stdout + err.stderr };
  }
}

afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const html = (entry: string, preloads: string[] = []) =>
  `<!doctype html><html><head><script type="module" crossorigin src="/assets/${entry}"></script>` +
  preloads.map((p) => `<link rel="modulepreload" crossorigin href="/assets/${p}">`).join('') +
  `</head><body></body></html>`;

describe('initialChunks', () => {
  it('takes the entry script, its modulepreloads and their static imports, never dynamic imports', () => {
    const dir = fixture({
      'site.html': html('site-A.js', ['dep-B.js']),
      'assets/site-A.js':
        'import{a}from"./dep-B.js";import"./side-C.js";const p=()=>import("./PanelPage-X.js");',
      'assets/dep-B.js': 'import{b}from"./deep-D.js";export const a=1;',
      'assets/side-C.js': 'console.log(1)',
      'assets/deep-D.js': 'export const b=2;',
      'assets/PanelPage-X.js': 'export default 1',
    });
    expect(initialChunks(dir, 'site.html').sort()).toEqual(
      ['assets/deep-D.js', 'assets/dep-B.js', 'assets/side-C.js', 'assets/site-A.js'].sort(),
    );
  });
});

describe('measure', () => {
  it('sums the gzip size of the initial chunks', () => {
    const dir = fixture({
      'site.html': html('site-A.js'),
      'assets/site-A.js': 'x'.repeat(10_000),
    });
    const r = measure(dir, 'site.html');
    expect(r.chunks).toHaveLength(1);
    expect(r.totalGzip).toBeGreaterThan(0);
    expect(r.totalGzip).toBeLessThan(1000);
  });
});

describe('check-bundle-budget CLI', () => {
  it('fails when a large (incompressible) initial chunk is over the budget', () => {
    const dir = fixture({
      'site.html': html('site-A.js'),
      'assets/site-A.js': randomBytes(200 * 1024).toString('base64'),
    });
    const r = run(dir, '--html', 'site.html', '--budget-kb', '170');
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/over budget/i);
  });

  it('passes under the budget and prints the per-chunk table', () => {
    const dir = fixture({ 'site.html': html('site-A.js'), 'assets/site-A.js': 'export const a=1;' });
    const r = run(dir, '--html', 'site.html', '--budget-kb', '170');
    expect(r.code).toBe(0);
    expect(r.out).toContain('assets/site-A.js');
  });

  it('fails when an initial chunk starts with a forbidden prefix (panel code in the first load)', () => {
    const dir = fixture({
      'site.html': html('site-A.js', ['PanelPage-X.js']),
      'assets/site-A.js': 'export const a=1;',
      'assets/PanelPage-X.js': 'export default 1',
    });
    const r = run(dir, '--html', 'site.html', '--forbid', 'assets/Panel');
    expect(r.code).toBe(1);
    expect(r.out).toContain('PanelPage-X.js');
  });

  it('fails loudly when the build or entry is missing (never passes vacuously)', () => {
    expect(run(path.join(tmpdir(), 'no-such-build-dk')).code).toBe(1);
    const dir = fixture({ 'site.html': '<html></html>' });
    expect(run(dir, '--html', 'site.html').code).toBe(1);
  });
});

describe('wiring', () => {
  const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  it('the site budget is D-159 (170 KB gzip) and forbids panel chunks', () => {
    expect(SITE_BUDGET_KB).toBe(170);
    expect(pkg.scripts['check:budget:site']).toBe(
      'node scripts/check-bundle-budget.mjs dist-site --html site.html --budget-kb 170 --forbid assets/Panel',
    );
  });
  it('CI runs it right after the site build', () => {
    const ci = readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8');
    const build = ci.indexOf('- run: npm run build:site');
    const check = ci.indexOf('- run: npm run check:budget:site');
    expect(build).toBeGreaterThan(-1);
    expect(check).toBeGreaterThan(build);
  });
});
