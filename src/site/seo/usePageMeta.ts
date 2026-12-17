import { useEffect, useLayoutEffect } from 'react';
import { create } from 'zustand';
import { useRouter } from '../router/router';
import type { RouteMatch } from '../router/routes';
import { applyHead, buildHead, type PageSeo } from './head';
import { SITE_NOINDEX, SITE_ORIGIN } from './pageMeta';

/** What the open page said about itself, for the path it said it about. */
const usePageSeoStore = create<{ path: string; seo: PageSeo | null }>(() => ({ path: '', seo: null }));

const pathOf = (url: string) => url.split('?')[0];

/**
 * The shell's half (KAN-179, KAN-243): on every address change writes the head of the route, with what the
 * page said about itself once its data is in (`usePageSeo`). A layout effect, so the head is right before paint.
 */
export function usePageMeta(): void {
  const url = useRouter((st) => st.url);
  const match = useRouter((st) => st.match);
  const { path, seo } = usePageSeoStore();
  useLayoutEffect(() => {
    writeHead(match, path === pathOf(url) ? (seo ?? undefined) : undefined);
  }, [url, match, path, seo]);
}

function writeHead(match: RouteMatch | null, own: PageSeo | undefined) {
  const ref = { name: match?.name ?? null, params: match?.params ?? {}, query: match?.query ?? {} };
  applyHead(document, buildHead(ref, SITE_ORIGIN, own, { noindexAll: SITE_NOINDEX }));
}

/**
 * A page describes itself once its data is in (a restaurant, a food, a campaign, the FAQ); the route's own
 * title and description until then. `undefined` = nothing to add yet.
 */
export function usePageSeo(seo: PageSeo | undefined): void {
  const url = useRouter((st) => st.url);
  const key = seo ? JSON.stringify(seo) : '';
  useEffect(() => {
    if (!key) return;
    const own = JSON.parse(key) as PageSeo;
    // Written here too, so the page is right even before (or without) the shell's next pass.
    writeHead(useRouter.getState().match, own);
    usePageSeoStore.setState({ path: pathOf(url), seo: own });
    return () => usePageSeoStore.setState({ path: '', seo: null });
  }, [key, url]);
}

/** A page names itself (shorthand for `usePageSeo({ title })`). */
export const usePageTitle = (title: string | undefined) => usePageSeo(title ? { title } : undefined);
