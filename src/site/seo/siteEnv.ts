import { siteEnv } from '@/config/env';
import { readOrigin } from './pageMeta';

/** The site origin of this build (`VITE_SITE_ORIGIN`, default D-153). */
export const SITE_ORIGIN = readOrigin(siteEnv.VITE_SITE_ORIGIN);
/** A demo or preview build (`VITE_SITE_NOINDEX=true`, set by the mock build): no page is indexed. */
export const SITE_NOINDEX = String(siteEnv.VITE_SITE_NOINDEX ?? '').trim() === 'true';
