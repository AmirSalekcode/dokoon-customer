import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// KAN-171: the site CSP is `style-src 'self'` without 'unsafe-inline', so markup parsed from the sprite may not
// carry style attributes (they would be blocked); the sprite's few styles live in global.css as classes.
const root = path.resolve(import.meta.dirname, '../../..');
const sprite = readFileSync(path.join(root, 'src/assets/art-sprite.svg'), 'utf8');
const global = readFileSync(path.join(root, 'src/styles/global.css'), 'utf8');

describe('art sprite under a strict CSP', () => {
  it('has no inline style attribute and no <style> element', () => {
    expect(sprite).not.toMatch(/\sstyle=/);
    expect(sprite).not.toMatch(/<style/);
  });

  it('keeps the sprite out of the layout and the logo gradient themable via classes', () => {
    expect(sprite).toMatch(/^<svg[^>]*class="dk-sprite"/);
    expect(sprite).toContain('class="dk-logo1"');
    expect(sprite).toContain('class="dk-logo2"');
    expect(global).toMatch(/\.dk-sprite\s*\{\s*position:\s*absolute;/);
    expect(global).toMatch(/\.dk-logo1\s*\{\s*stop-color:\s*var\(--logo1\)/);
    expect(global).toMatch(/\.dk-logo2\s*\{\s*stop-color:\s*var\(--logo2\)/);
  });
});
