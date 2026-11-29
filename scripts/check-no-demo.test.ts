import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';
import { DEMO_MARKERS, findDemoMarkers } from './check-no-demo.mjs';

// KAN-128: the production site build must not carry design sample data.
const script = path.join(__dirname, 'check-no-demo.mjs');
const dirs: string[] = [];
function fixture(files: Record<string, string>) {
  const dir = mkdtempSync(path.join(tmpdir(), 'dk-demo-'));
  dirs.push(dir);
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    writeFileSync(path.join(dir, name), text);
  }
  return dir;
}
/** Exit code and output of the CLI. */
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

describe('findDemoMarkers', () => {
  it('covers the demo account, the demo box, fake contacts and the eNamad placeholder', () => {
    for (const m of ['09130000001', '۰۹۱۳۰۰۰۰۰۰۱', 'ورود نمونه', 'آدرس نمونه', 'جای نماد'])
      expect(DEMO_MARKERS).toContain(m);
  });

  it('finds markers written raw or as \\u escapes (minifiers may escape non-ASCII)', () => {
    const escaped = JSON.stringify('ورود نمونه').replace(
      /[^\x20-\x7e]/g,
      (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`,
    );
    const hits = findDemoMarkers([
      { file: 'a.js', text: 'const p="09130000001"' },
      { file: 'b.js', text: `const t=${escaped}` },
      { file: 'c.js', text: 'const ok="سلام"' },
    ]);
    expect(hits).toEqual([
      { file: 'a.js', marker: '09130000001' },
      { file: 'b.js', marker: 'ورود نمونه' },
    ]);
  });
});

describe('check-no-demo CLI', () => {
  it('fails on a build folder that contains a marker', () => {
    const r = run(fixture({ 'site.html': '<p>ok</p>', 'assets/x.js': 'x="۰۹۱۳۰۰۰۰۰۰۱"' }));
    expect(r.code).toBe(1);
    expect(r.out).toContain('assets');
  });

  it('passes on a clean build folder', () => {
    const r = run(fixture({ 'site.html': '<p>ok</p>', 'assets/x.js': 'x=1' }));
    expect(r.code).toBe(0);
  });

  it('--expect-demo turns it around: a demo build must contain the markers', () => {
    expect(run(fixture({ 'a.js': 'x="09130000001"' }), '--expect-demo').code).toBe(0);
    expect(run(fixture({ 'a.js': 'x=1' }), '--expect-demo').code).toBe(1);
  });

  it('fails when the folder does not exist (no silent pass)', () => {
    expect(run(path.join(tmpdir(), 'dk-demo-missing-folder')).code).toBe(1);
  });
});
