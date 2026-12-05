import path from 'node:path';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

// KAN-171: raw HTML is a lint error in the public site (ROADMAP-SITE §2 «HTML»): dangerouslySetInnerHTML,
// innerHTML / outerHTML writes, insertAdjacentHTML and document.write. The design rule on the same
// `no-restricted-syntax` option (no hex colors in style) must keep working there.
const root = path.resolve(import.meta.dirname, '..');
const eslint = new ESLint({ cwd: root });

async function messages(code: string, file = 'src/site/__lint_fixture__.tsx') {
  const [result] = await eslint.lintText(code, { filePath: path.join(root, file) });
  return result.messages.map((m) => m.message);
}

describe('ESLint: no raw HTML in src/site', () => {
  it.each([
    [
      'dangerouslySetInnerHTML',
      'export const A = (p: { h: string }) => <div dangerouslySetInnerHTML={{ __html: p.h }} />;',
    ],
    ['innerHTML write', 'export function f(el: HTMLElement, h: string) { el.innerHTML = h; }'],
    ['innerHTML +=', 'export function f(el: HTMLElement, h: string) { el.innerHTML += h; }'],
    ['outerHTML write', 'export function f(el: HTMLElement, h: string) { el.outerHTML = h; }'],
    [
      'insertAdjacentHTML',
      "export function f(el: HTMLElement, h: string) { el.insertAdjacentHTML('beforeend', h); }",
    ],
    ['document.write', 'export function f(h: string) { document.write(h); }'],
  ])('%s is an error', async (_name, code) => {
    expect((await messages(code)).join('\n')).toMatch(/raw HTML/);
  });

  it('keeps the design rule (no hex color in style)', async () => {
    expect((await messages("export const A = () => <div style={{ color: '#fff' }} />;")).join('\n')).toMatch(
      /design tokens/,
    );
  });

  it('allows text, and reading innerHTML', async () => {
    expect(
      await messages(
        'export const A = (p: { t: string }) => <p>{p.t}</p>;\nexport const n = (el: HTMLElement) => el.innerHTML.length;',
      ),
    ).toEqual([]);
  });
});
