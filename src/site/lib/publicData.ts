import { orElse, unwrap } from '@/api/useApi';
import { usePlaceQuery } from '@/lib/place';
import { siteApi } from '../auth/session';
import { useSiteQuery } from './useSiteQuery';

/** Public content from the server (D-154). */
export const useSupportInfo = () => useSiteQuery(() => unwrap(siteApi().GET('/support/info')), []);
export const useCities = () => useSiteQuery(() => unwrap(siteApi().GET('/cities')), []);
export const useHomeSections = (cityId?: string) => {
  const at = usePlaceQuery();
  return useSiteQuery(
    () => unwrap(siteApi().GET('/home', { params: { query: { cityId, ...at.query } } })),
    [cityId, at.key],
  );
};
export const useContent = (key: 'about' | 'terms' | 'privacy' | 'cookies' | 'partner-terms') =>
  useSiteQuery(
    // 404 / 422 = the owner has not published this text yet; the page says «به‌زودی», not «page not found».
    () => orElse(unwrap(siteApi().GET('/content/{key}', { params: { path: { key } } })), [404, 422], {}),
    [key],
  );
