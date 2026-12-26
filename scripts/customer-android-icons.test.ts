import brand from '../brand/brand.json' with { type: 'json' };
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Customer Android app (the test APK): launcher icon and native launch screen are the Dokoon logo
 * (owner request 2026-11-28), not Capacitor's default blue "X". Rendered by
 * scripts/gen-android-customer-icons.mjs from brand/logo/app-icon.svg — the same tile as the PWA icon.
 */
const root = path.resolve(__dirname, '..');
const res = (f: string) => path.join(root, 'android/app/src/main/res', f);
const read = (f: string) => readFileSync(res(f));
const sha = (f: string) => createHash('sha256').update(read(f)).digest('hex').slice(0, 16);

/** Width × height from the PNG IHDR chunk (bytes 16–23). */
function pngSize(f: string): [number, number] {
  const b = read(f);
  expect(b.subarray(1, 4).toString('latin1'), `${f} is a PNG`).toBe('PNG');
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

// sha256 prefixes of Capacitor's template files that shipped until now.
const CAPACITOR_DEFAULTS = new Set([
  '87cb2f2ffe992652', // mipmap-xxxhdpi/ic_launcher.png
  'ab93096331e7cd8e', // mipmap-xxxhdpi/ic_launcher_round.png
  'bd24fd383253bf8d', // mipmap-xxxhdpi/ic_launcher_foreground.png
  '5cf98b4451bd99b2', // drawable/splash.png
  '0c7f1212f25b7b90', // drawable-port-xxhdpi/splash.png
]);

const DENSITY: Record<string, number> = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

describe('customer Android app icon = Dokoon logo', () => {
  it('has a generator script that renders from the Dokoon logo', () => {
    const script = readFileSync(path.join(root, 'scripts/gen-android-customer-icons.mjs'), 'utf8');
    expect(script).toContain("readLogo('app-icon.svg'");
    expect(script).toContain("'android/app/src/main/res'");
  });

  it('launcher icons exist at every density with the right size and are not the Capacitor default', () => {
    for (const [d, k] of Object.entries(DENSITY)) {
      const launcher = Math.round(48 * k);
      const fg = Math.round(108 * k);
      expect(pngSize(`mipmap-${d}/ic_launcher.png`)).toEqual([launcher, launcher]);
      expect(pngSize(`mipmap-${d}/ic_launcher_round.png`)).toEqual([launcher, launcher]);
      expect(pngSize(`mipmap-${d}/ic_launcher_foreground.png`)).toEqual([fg, fg]);
    }
    for (const f of [
      'mipmap-xxxhdpi/ic_launcher.png',
      'mipmap-xxxhdpi/ic_launcher_round.png',
      'mipmap-xxxhdpi/ic_launcher_foreground.png',
    ])
      expect(CAPACITOR_DEFAULTS.has(sha(f)), `${f} is still the Capacitor default`).toBe(false);
  });

  it('adaptive icon: Dokoon navy background behind the logo foreground', () => {
    const xml = readFileSync(res('mipmap-anydpi-v26/ic_launcher.xml'), 'utf8');
    expect(xml).toContain('@color/ic_launcher_background');
    expect(xml).toContain('@mipmap/ic_launcher_foreground');
    expect(readFileSync(res('values/ic_launcher_background.xml'), 'utf8')).toContain(
      brand.appIcon.background,
    );
  });

  it('native launch screen: logo on the app background, light and dark (night) variants', () => {
    const SPLASH: Record<string, [number, number]> = {
      drawable: [480, 320],
      'drawable-port-mdpi': [320, 480],
      'drawable-port-hdpi': [480, 800],
      'drawable-port-xhdpi': [720, 1280],
      'drawable-port-xxhdpi': [960, 1600],
      'drawable-port-xxxhdpi': [1280, 1920],
      'drawable-land-mdpi': [480, 320],
      'drawable-land-hdpi': [800, 480],
      'drawable-land-xhdpi': [1280, 720],
      'drawable-land-xxhdpi': [1600, 960],
      'drawable-land-xxxhdpi': [1920, 1280],
    };
    for (const [dir, size] of Object.entries(SPLASH)) {
      expect(pngSize(`${dir}/splash.png`), dir).toEqual(size);
      // Android picks drawable-…-night-… on phones in dark mode (qualifier order: orientation, night, density).
      const night =
        dir === 'drawable' ? 'drawable-night' : dir.replace(/-(m|h|xh|xxh|xxxh)dpi$/, '-night-$1dpi');
      expect(existsSync(res(`${night}/splash.png`)), night).toBe(true);
      expect(pngSize(`${night}/splash.png`), night).toEqual(size);
      expect(sha(`${night}/splash.png`)).not.toBe(sha(`${dir}/splash.png`));
    }
    for (const f of ['drawable/splash.png', 'drawable-port-xxhdpi/splash.png'])
      expect(CAPACITOR_DEFAULTS.has(sha(f)), `${f} is still the Capacitor default`).toBe(false);
  });
});
