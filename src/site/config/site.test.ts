import { describe, expect, it } from 'vitest';
import { readSiteConfig } from './site';

// KAN-132: public VITE_SITE_* values; an empty or unsafe value means the item is not rendered.
describe('readSiteConfig', () => {
  it('reads the install links and the APK checksum', () => {
    const sha = 'a'.repeat(64);
    expect(
      readSiteConfig({
        VITE_SITE_PWA_URL: ' https://app.example.test/ ',
        VITE_SITE_APK_URL: 'https://dl.example.test/dokoon.apk',
        VITE_SITE_APK_SHA256: sha.toUpperCase(),
        VITE_SITE_BAZAAR_URL: 'https://bazaar.example.test/x',
        VITE_SITE_MYKET_URL: '',
      }),
    ).toEqual({
      pwaUrl: 'https://app.example.test/',
      apkUrl: 'https://dl.example.test/dokoon.apk',
      apkSha256: sha,
      bazaarUrl: 'https://bazaar.example.test/x',
      myketUrl: undefined,
      paymentHosts: [],
    });
  });

  it('drops unsafe links and a malformed checksum', () => {
    const c = readSiteConfig({ VITE_SITE_PWA_URL: 'javascript:alert(1)', VITE_SITE_APK_SHA256: 'abc' });
    expect(c.pwaUrl).toBeUndefined();
    expect(c.apkSha256).toBeUndefined();
  });
});
