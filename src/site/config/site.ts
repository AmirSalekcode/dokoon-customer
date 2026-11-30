import { siteEnv } from '@/config/env';
import { safeUrl } from '@/site/lib/safeUrl';

/**
 * Public site settings from `VITE_SITE_*` (all public, never secrets). An empty or unsafe value is
 * `undefined`, and the item that needs it is not rendered (ROADMAP-SITE §2).
 */
export interface SiteConfig {
  pwaUrl: string | undefined;
  apkUrl: string | undefined;
  /** SHA-256 of the APK, 64 hex characters. */
  apkSha256: string | undefined;
  bazaarUrl: string | undefined;
  myketUrl: string | undefined;
}

type Env = Record<string, unknown>;

const text = (env: Env, key: string) => String(env[key] ?? '').trim();
const url = (env: Env, key: string) => safeUrl(text(env, key));

export function readSiteConfig(env: Env): SiteConfig {
  const sha = text(env, 'VITE_SITE_APK_SHA256').toLowerCase();
  return {
    pwaUrl: url(env, 'VITE_SITE_PWA_URL'),
    apkUrl: url(env, 'VITE_SITE_APK_URL'),
    apkSha256: /^[0-9a-f]{64}$/.test(sha) ? sha : undefined,
    bazaarUrl: url(env, 'VITE_SITE_BAZAAR_URL'),
    myketUrl: url(env, 'VITE_SITE_MYKET_URL'),
  };
}

export const siteConfig = readSiteConfig(siteEnv);
