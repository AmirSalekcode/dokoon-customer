import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { APP_NAME, BRAND } from '@/brand';
import generated from './logo.generated.ts?raw';
import { LOGO_SPRITE } from './logo.generated';

// The brand folder (`brand/`) is the only place with the platform's name and logos.
const root = path.resolve(import.meta.dirname, '../..');
const read = (f: string) => readFileSync(path.join(root, f), 'utf8');
const node = (code: string) =>
  execFileSync(process.execPath, ['--input-type=module', '-e', code], { cwd: root, encoding: 'utf8' }).trim();

/** The current name and the retired ones, as whole words. */
const NAMES = new RegExp(`(?<!\\p{L})(?:${[BRAND.name, 'دکون'].join('|')})(?!\\p{L})`, 'u');

/** Hard-coded names in string literals, templates, JSX text and regexes (comments may mention the name). */
function hardCoded(file: string): string[] {
  const text = read(file);
  if (!NAMES.test(text)) return [];
  if (!/\.(ts|tsx|js|mjs)$/.test(file)) return [file];
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const visit = (n: ts.Node) => {
    if ((ts.isLiteralExpression(n) || ts.isTemplateLiteralToken(n) || ts.isJsxText(n)) && NAMES.test(n.text))
      found.push(`${file}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`);
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return found;
}

describe('brand folder is the single source', () => {
  it('no name is hard-coded in code, tests, HTML shells, configs or CI', () => {
    const files = execFileSync(
      'git',
      [
        'ls-files',
        '--cached',
        '--others',
        '--exclude-standard',
        ...[
          'src',
          'e2e*',
          'perf',
          'scripts',
          'docker',
          '.github',
          '*.html',
          'vite*.ts',
          '*capacitor.config.ts',
        ],
      ],
      { cwd: root, encoding: 'utf8' },
    )
      .split('\n')
      .filter((f) => /\.(ts|tsx|js|mjs|css|html|yml|conf|sh)$/.test(f))
      .filter((f) => !/^prototype|schema\.d\.ts$|^src\/brand\/brand\.test\.ts$/.test(f));
    expect(files.length).toBeGreaterThan(500);
    expect(files.flatMap(hardCoded)).toEqual([]);
  });

  it('generated files match the brand folder (else run `npm run brand:apply`)', () => {
    const hash = node("import { brandHash } from './scripts/brand/source.mjs'; console.log(brandHash())");
    expect(generated).toContain(`// brand: ${hash}\n`);
    for (const [dir, name] of [
      ['android', APP_NAME.customer],
      ['android-panel/android', APP_NAME.restaurant],
      ['android-courier/android', APP_NAME.courier],
    ])
      expect(read(`${dir}/app/src/main/res/values/strings.xml`)).toContain(
        `<string name="app_name">${name}</string>`,
      );
  });

  it('the logo sprite works under the strict CSP and has every symbol the apps use', () => {
    expect(LOGO_SPRITE).not.toMatch(/\sstyle=|<style|<script/);
    for (const id of ['dk-logo', 'dk-mark', 'dk-app-symbol'])
      expect(LOGO_SPRITE).toContain(`<symbol id="${id}"`);
  });
});
