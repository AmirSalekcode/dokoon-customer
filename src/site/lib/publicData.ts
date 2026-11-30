import { unwrap } from '@/api/useApi';
import { siteApi } from '../auth/session';
import { useSiteQuery } from './useSiteQuery';

/** Public content from the server (D-154). */
export const useSupportInfo = () => useSiteQuery(() => unwrap(siteApi().GET('/support/info')), []);
