import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ADMIN_DEMO_MARKERS, findDemoMarkers } from '../../../scripts/check-no-demo.mjs';

/**
 * KAN-238: the production build check (`npm run check:no-demo:admin`) looks for these markers, so each one must
 * really be in the mock code (otherwise the check would pass on nothing), and the check must see them in text
 * a minifier has escaped.
 */
const mocks = readFileSync(path.resolve(import.meta.dirname, 'handlers.ts'), 'utf8');
describe('admin demo-data check', () => {
  it.each(ADMIN_DEMO_MARKERS)('marker %s comes from the mock handlers', (marker) => {
    expect(mocks.includes(marker)).toBe(true);
  });
  it('finds a marker raw and as \\u escapes, and nothing in clean text', () => {
    const hit = (text: string) => findDemoMarkers([{ file: 'a.js', text }], ADMIN_DEMO_MARKERS).length;
    expect(hit('x="Dokoon@1405"')).toBe(1);
    expect(
      hit(
        'x="\\u0646\\u0645\\u0627\\u06cc\\u0646\\u062f\\u0647\\u200c\\u06cc \\u0634\\u0647\\u0631\\u0636\\u0627"',
      ),
    ).toBe(1);
    expect(hit('const a = 1;')).toBe(0);
  });
});
