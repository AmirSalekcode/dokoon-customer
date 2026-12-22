import { unwrap } from '@/api/useApi';
import { siteApi } from '../auth/session';
import { useSiteQuery } from './useSiteQuery';

/** Public content from the server (D-154). */
export const useSupportInfo = () => useSiteQuery(() => unwrap(siteApi().GET('/support/info')), []);
export const useCities = () => useSiteQuery(() => unwrap(siteApi().GET('/cities')), []);
export const useHomeSections = (cityId?: string) =>
  useSiteQuery(() => unwrap(siteApi().GET('/home', { params: { query: { cityId } } })), [cityId]);
export const useContent = (key: 'about' | 'terms' | 'privacy' | 'cookies' | 'partner-terms') =>
  useSiteQuery(() => unwrap(siteApi().GET('/content/{key}', { params: { path: { key } } })), [key]);
