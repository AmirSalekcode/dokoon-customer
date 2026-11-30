import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// KAN-131: jsdom does not apply CSS modules, so the reduced-motion rule is checked in the stylesheet.
describe('Marquee under reduced motion', () => {
  it('stops the band and drops the looping copy', () => {
    const css = readFileSync(path.join(__dirname, 'Marquee.module.css'), 'utf8');
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toMatch(/\.track \{[^}]*animation: none;/);
    expect(reduced).toMatch(/\.copy \{[^}]*display: none;/);
  });
});
