import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEMO_MARKERS } from '../../../scripts/check-no-demo.mjs';
import { isDemo, loadSiteDemo } from './demo';

// KAN-128: design sample data exists only in dev and mock builds, never in the production site build.
describe('isDemo', () => {
  it('is true in the dev server and in mock builds', () => {
    expect(isDemo({ DEV: true, MODE: 'development' })).toBe(true);
    expect(isDemo({ DEV: false, MODE: 'mock' })).toBe(true);
  });

  it('is false in a production build (and any other non-mock build mode)', () => {
    expect(isDemo({ DEV: false, MODE: 'production' })).toBe(false);
    expect(isDemo({ DEV: false, MODE: 'staging' })).toBe(false);
  });

  it('defaults to the current build (unit tests run in dev mode)', () => {
    expect(isDemo()).toBe(true);
  });
});

describe('loadSiteDemo', () => {
  it('loads the design sample data in a demo build', async () => {
    const demo = await loadSiteDemo();
    expect(demo).not.toBeNull();
    expect(demo!.ownerAccount).toEqual({ phone: '09130000001', otp: '1234' });
    expect(demo!.demoBox.label).toBe('ورود نمونه');
    expect(demo!.homeStats.length).toBeGreaterThan(0);
    expect(demo!.contacts.length).toBeGreaterThan(0);
    expect(demo!.eNamadPlaceholder).toContain('اینماد');
  });

  it('every leak marker of scripts/check-no-demo.mjs comes from the sample data (so the check is never vacuous)', () => {
    const src = readFileSync(path.join(__dirname, 'demoData.ts'), 'utf8');
    for (const m of DEMO_MARKERS) expect(src, m).toContain(m);
  });
});
