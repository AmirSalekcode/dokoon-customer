import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// KAN-174 (D-150): what the site's cookie session relies on is written down for the backend (contract note 43),
// and no site code ever reads a token from an answer.
const root = path.resolve(import.meta.dirname, '../../..');
const notes = readFileSync(path.join(root, 'docs/contract-notes.md'), 'utf8');
const note43 = notes.slice(notes.indexOf('\n43. '), notes.indexOf('\n44. '));

describe('contract note 43: cookie session', () => {
  it('asks for HttpOnly + Secure + SameSite session cookies, Path=/', () => {
    expect(note43).toMatch(/HttpOnly; Secure; SameSite=(Lax|Strict); Path=\//);
  });
  it('asks for a readable dk_csrf cookie echoed as X-CSRF-Token on every write, checked with Origin', () => {
    expect(note43).toContain('dk_csrf');
    expect(note43).toMatch(/POST\/PUT\/PATCH\/DELETE[^]*X-CSRF-Token/);
    expect(note43).toMatch(/Origin/);
    expect(note43).toMatch(/403/);
  });
  it('asks for credentials with CORS limited to the site origin, cookie refresh and logout clearing', () => {
    expect(note43).toMatch(/credentials: 'include'/);
    expect(note43).toMatch(/CORS allows the site origin/);
    expect(note43).toMatch(/refresh cookie/);
    expect(note43).toMatch(/logout[^]*clear/);
  });
});

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return name === 'mocks' ? [] : sources(full);
    return /\.(ts|tsx)$/.test(name) && !/\.(test|stories)\./.test(name) ? [full] : [];
  });
}

describe('site code', () => {
  it('never reads accessToken / refreshToken and never touches IndexedDB', () => {
    const hits = sources(path.join(root, 'src/site')).filter((f) =>
      /accessToken|refreshToken|indexedDB/.test(readFileSync(f, 'utf8')),
    );
    expect(hits.map((f) => path.relative(root, f))).toEqual([]);
  });
});
