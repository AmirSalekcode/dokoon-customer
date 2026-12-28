import { APP_NAME } from '@/brand';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Courier Android app (KAN-103, D-125): its package id can never change after the first store upload,
 * so every place that declares it must agree — and the customer app must keep its own id.
 */
const ID = 'ir.loghmechiapp.courier';
const RESTAURANT = 'ir.loghmechiapp.restaurant';
const CUSTOMER = 'ir.loghmechiapp.customer';
const root = path.resolve(__dirname, '../..');
const read = (f: string) => readFileSync(path.join(root, f), 'utf8');
const esc = (s: string) => s.replace(/\./g, '\\.');
const APP = 'android-courier/android/app';

describe('courier Android package id', () => {
  it('android-courier/capacitor.config.ts: id, name and the panel bundle', () => {
    const c = read('android-courier/capacitor.config.ts');
    expect(c).toMatch(new RegExp(`appId: '${esc(ID)}'`));
    expect(c).toContain('appName: `${brand.name} ${brand.appSuffix.courier}`');
    expect(c).toContain("webDir: '../dist-courier'");
  });

  it('Gradle namespace and applicationId match', () => {
    const g = read(`${APP}/build.gradle`);
    expect(g).toContain(`namespace = "${ID}"`);
    expect(g).toContain(`applicationId "${ID}"`);
  });

  it('MainActivity lives in the matching Java package', () => {
    const f = `${APP}/src/main/java/${ID.replace(/\./g, '/')}/MainActivity.java`;
    expect(existsSync(path.join(root, f)), f).toBe(true);
    expect(read(f)).toMatch(new RegExp(`^package ${esc(ID)};`, 'm'));
  });

  it('strings.xml: label, package name and deep-link scheme', () => {
    const s = read(`${APP}/src/main/res/values/strings.xml`);
    expect(s).toContain(`<string name="app_name">${APP_NAME.courier}</string>`);
    expect(s).toContain(`<string name="package_name">${ID}</string>`);
    expect(s).toContain(`<string name="custom_url_scheme">${ID}</string>`);
    expect(read(`${APP}/src/main/AndroidManifest.xml`)).toContain(
      '<data android:scheme="@string/custom_url_scheme" />',
    );
  });

  it('the scheme the web code parses is the package id', () => {
    expect(read('src/courier/native/app.ts')).toContain(`COURIER_SCHEME = '${ID}'`);
  });

  it('the customer and restaurant apps keep their own ids', () => {
    expect(read('capacitor.config.ts')).toContain(`appId: '${CUSTOMER}'`);
    expect(read('android/app/build.gradle')).toContain(`applicationId "${CUSTOMER}"`);
    expect(read('android-panel/capacitor.config.ts')).toContain(`appId: '${RESTAURANT}'`);
    for (const f of [
      'android-courier/capacitor.config.ts',
      `${APP}/build.gradle`,
      `${APP}/src/main/res/values/strings.xml`,
    ])
      for (const other of [CUSTOMER, RESTAURANT]) expect(read(f), f).not.toContain(other);
  });

  it('phones are portrait, tablets rotate, the offer alert rings without a tap', () => {
    const m = read(`${APP}/src/main/java/${ID.replace(/\./g, '/')}/MainActivity.java`);
    expect(m).toContain('SCREEN_ORIENTATION_PORTRAIT');
    expect(m).toContain('smallestScreenWidthDp >= TABLET_MIN_DP');
    expect(m).toContain('setMediaPlaybackRequiresUserGesture(false)');
  });

  it('release signing comes only from the environment', () => {
    const g = read(`${APP}/build.gradle`);
    expect(g).toContain('System.getenv("ANDROID_KEYSTORE_FILE")');
    expect(g).toContain('System.getenv("ANDROID_VERSION_CODE")');
  });
});

describe('courier Android project wiring', () => {
  it('uses the shared Dokoon plugin (Keystore session) and the courier web bundle', () => {
    expect(read('android-courier/android/settings.gradle')).toContain(
      "'../../native-android/dokoon-plugins'",
    );
    expect(read(`${APP}/build.gradle`)).toContain("implementation project(':dokoon-plugins')");
    const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
    expect(pkg.scripts['cap:courier:sync']).toContain('build:courier:mock');
    expect(pkg.scripts['cap:courier:sync']).toContain('scripts/courier-android-web.mjs');
    expect(pkg.scripts['android:courier:debug']).toContain('android-courier/android assembleDebug');
  });
});

describe('courier native features (KAN-104)', () => {
  const manifest = () => read(`${APP}/src/main/AndroidManifest.xml`);

  it('declares the foreground location service and its permissions, never background location', () => {
    const m = manifest();
    expect(m).toContain('android:name="ir.loghmechiapp.plugins.LocationService"');
    expect(m).toContain('android:foregroundServiceType="location"');
    for (const p of [
      'ACCESS_FINE_LOCATION',
      'ACCESS_COARSE_LOCATION',
      'FOREGROUND_SERVICE_LOCATION',
      'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
    ])
      expect(m, p).toContain(`android.permission.${p}"`);
    expect(m).not.toContain('android:name="android.permission.ACCESS_BACKGROUND_LOCATION"');
  });

  it('the shared plugin manifest and the other apps stay free of location and battery permissions', () => {
    for (const f of [
      'native-android/dokoon-plugins/src/main/AndroidManifest.xml',
      'android-panel/android/app/src/main/AndroidManifest.xml',
      'android/app/src/main/AndroidManifest.xml',
    ]) {
      const m = read(f);
      expect(m, f).not.toMatch(/LOCATION|IGNORE_BATTERY|LocationService/);
    }
  });
});
