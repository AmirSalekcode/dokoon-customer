import { useEffect } from 'react';
import { PERIODS, useReports, type Period } from '@/panel/public';
import { replaceUrl, useRouter } from '../router/router';
import { buildPath, type Query } from '../router/routes';

/*
 * The report period lives in the URL (`/panel/reports?period=week`, KAN-167), so a link or a reload shows
 * the same period. A period is a view of the same screen, not a new page: switching it replaces the URL
 * (back still leaves the reports page) and never rebuilds the panel's stack.
 */

/** Query keys that only change the view of the panel screen they belong to. */
const VIEW_KEYS = ['period'];

export const periodFromQuery = (q: Query): Period =>
  (PERIODS as readonly string[]).includes(q.period ?? '') ? (q.period as Period) : 'today';

export const reportsUrl = (p: Period): string =>
  buildPath('panelReports', {}, p === 'today' ? {} : { period: p });

const withoutViewKeys = (url: string) => {
  const u = new URL(url, 'http://x');
  for (const k of VIEW_KEYS) u.searchParams.delete(k);
  return u.pathname + u.search;
};

/** True when `url` shows the panel screen whose own URL is `screenUrl` (only view keys differ). */
export const samePanelUrl = (screenUrl: string | null, url: string): boolean =>
  screenUrl !== null && withoutViewKeys(screenUrl) === withoutViewKeys(url);

/**
 * `/panel/settlements` shows the same reports page as `/panel/reports`; it brings the settlements section
 * into view once the list is there (KAN-168).
 */
export function useSettlementsAnchor() {
  const name = useRouter((st) => st.match?.name);
  const ready = useReports((st) => st.settlements.status !== 'idle' && st.settlements.status !== 'loading');
  useEffect(() => {
    if (name !== 'panelSettlements' || !ready) return;
    const id = requestAnimationFrame(() =>
      document.getElementById('rep-settle')?.scrollIntoView({ block: 'start' }),
    );
    return () => cancelAnimationFrame(id);
  }, [name, ready]);
}

/** Keeps the reports store's period and the URL in step, both ways. */
export function useReportsPeriodUrl() {
  const match = useRouter((st) => st.match);

  useEffect(() => {
    if (match?.name !== 'panelReports') return;
    const p = periodFromQuery(match.query);
    if (useReports.getState().period !== p) useReports.getState().setPeriod(p);
  }, [match]);

  useEffect(
    () =>
      useReports.subscribe((st, prev) => {
        if (st.period === prev.period) return;
        const m = useRouter.getState().match;
        if (m?.name === 'panelReports' && periodFromQuery(m.query) !== st.period)
          replaceUrl(reportsUrl(st.period));
      }),
    [],
  );
}
