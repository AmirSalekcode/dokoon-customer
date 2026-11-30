import { useApi } from '@/api/useApi';

/**
 * The apps' request hook without their screen navigation: the site shows errors in place (AsyncView).
 * `deps` must be primitives.
 */
export const useSiteQuery = <T>(
  fetcher: () => Promise<T>,
  deps: (string | number | boolean | null | undefined)[],
) => useApi(fetcher, deps, { fullPageErrors: false });

export type SiteQuery<T> = ReturnType<typeof useSiteQuery<T>>;
