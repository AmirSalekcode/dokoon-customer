import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// KAN-128: the sample-data leak check runs in CI and in production site images.
describe('wiring (CI, Dockerfile, npm scripts)', () => {
  const read = (f: string) => readFileSync(path.join(__dirname, '..', f), 'utf8');

  it('npm scripts check the production build and that the mock build still carries the data', () => {
    const { scripts } = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
    expect(scripts['check:no-demo:site']).toBe('node scripts/check-no-demo.mjs dist-site');
    expect(scripts['check:demo:site-mock']).toBe(
      'vite build --config vite.site.config.ts --mode mock --outDir dist-site-mock && node scripts/check-no-demo.mjs dist-site-mock --expect-demo',
    );
  });

  it('the CI quality job runs both checks after the production site build', () => {
    const ci = read('.github/workflows/ci.yml');
    const build = ci.indexOf('npm run build:site');
    expect(build).toBeGreaterThan(-1);
    expect(ci.indexOf('npm run check:no-demo:site')).toBeGreaterThan(build);
    expect(ci).toContain('npm run check:demo:site-mock');
  });

  it('a production site image refuses to build with sample data in it', () => {
    expect(read('Dockerfile')).toContain(
      'if [ "$APP" = site ] && [ "$BUILD_MODE" = production ]; then node scripts/check-no-demo.mjs out; fi',
    );
  });

  it('the mock output folder is never committed, linted nor sent to Docker', () => {
    expect(read('.gitignore')).toMatch(/^dist-site-mock\/$/m);
    expect(read('.dockerignore')).toMatch(/^dist-site-mock$/m);
    expect(read('.prettierignore')).toMatch(/^dist-site-mock$/m);
    expect(read('eslint.config.js')).toContain("'dist-site-mock'");
  });
});

// KAN-238: the same guard for the admin panel's demo accounts.
describe('admin wiring (CI, Dockerfile, npm scripts)', () => {
  const read = (f: string) => readFileSync(path.join(__dirname, '..', f), 'utf8');
  it('npm scripts check the production admin build and that the mock build still carries the data', () => {
    const { scripts } = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
    expect(scripts['check:no-demo:admin']).toBe('node scripts/check-no-demo.mjs dist-admin --set=admin');
    expect(scripts['check:demo:admin-mock']).toBe(
      'vite build --config vite.admin.config.ts --mode mock --outDir dist-admin-mock && node scripts/check-no-demo.mjs dist-admin-mock --expect-demo --set=admin',
    );
  });
  it('CI runs both checks after the production admin build', () => {
    const ci = read('.github/workflows/ci.yml');
    const build = ci.indexOf('npm run build:admin');
    expect(build).toBeGreaterThan(-1);
    expect(ci.indexOf('npm run check:no-demo:admin')).toBeGreaterThan(build);
    expect(ci).toContain('npm run check:demo:admin-mock');
    expect(ci).toContain('perf/admin/*.js');
  });
  it('a production admin image refuses to build with demo accounts in it', () => {
    expect(read('Dockerfile')).toContain(
      'if [ "$APP" = admin ] && [ "$BUILD_MODE" = production ]; then node scripts/check-no-demo.mjs out --set=admin; fi',
    );
  });
  it('the admin mock output folder is never committed, linted nor sent to Docker', () => {
    expect(read('.gitignore')).toMatch(/^dist-admin-mock\/$/m);
    expect(read('.dockerignore')).toMatch(/^dist-admin-mock$/m);
    expect(read('.prettierignore')).toMatch(/^dist-admin-mock$/m);
    expect(read('eslint.config.js')).toContain("'dist-admin-mock'");
  });
});
