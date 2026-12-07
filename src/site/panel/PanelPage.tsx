import { useEffect, useRef, useState } from 'react';
import { toast } from '@/ui/toast';
import {
  PanelOverlayHost,
  PrintHost,
  reconnectLive,
  setPanelApi,
  setReportDisplay,
  toggleOpen,
  useLive,
  usePanelNav,
  useRestaurant,
  useShift,
  useShiftLive,
  type PanelApi,
} from '@/panel/public';
import { signOutAll, siteRestaurantApi } from '../auth/session';
import { goUrl, replaceUrl, useRouter } from '../router/router';
import { PanelHeader } from './PanelHeader';
import { siteScreenFor } from './siteScreens';
import {
  isPanelRoute,
  panelLead,
  panelTitle,
  sectionOf,
  stackForRoute,
  targetForRoute,
  urlForScreen,
} from './panelUrls';
import { isDemo } from '../config/demo';
import { ReportExport } from './reports/ReportExport';
import { samePanelUrl, useReportsPeriodUrl, useSettlementsAnchor } from './reportsUrl';
import { needsShift, rememberShiftTarget, takeShiftTarget } from './shiftGate';
import './panel.css';
import s from './PanelPage.module.css';

const here = () => window.location.pathname + window.location.search;

/**
 * True when the stack's top already is the screen of the current URL. Needed where two URLs show one screen
 * (`/panel/settlements` is the reports page, KAN-168): its own URL differs, but the page is the right one.
 */
function topShowsRoute(top: { screen: string; params: Record<string, string> } | undefined) {
  const m = useRouter.getState().match;
  if (!top || !m || !isPanelRoute(m.name)) return false;
  const t = targetForRoute(m.name, m.params, m.query);
  return t.screen === top.screen && JSON.stringify(t.params) === JSON.stringify(top.params);
}

/**
 * The panel's screens run on the site's cookie-session client; the stack the screens navigate with is kept
 * in step with the URL both ways (KAN-159): a URL resets the stack to its screen, and a screen that pushes
 * another one moves the URL (new history entry). Sub-screens without their own URL stay on their parent's.
 */
function useUrlSync() {
  const match = useRouter((st) => st.match);
  const url = useRouter((st) => st.url);
  const settled = useRef<string | null>(null);
  const syncing = useRef(false);

  useEffect(() => {
    if (!match || !isPanelRoute(match.name)) return;
    // Sound needs the tap of «شروع شیفت» in this page load.
    if (needsShift(match.name, useShift.getState().started)) {
      rememberShiftTarget(here());
      replaceUrl(urlForScreen('shift') ?? '/panel/shift');
      return;
    }
    const nav = usePanelNav.getState();
    const top = nav.stack[nav.stack.length - 1];
    // Already showing it (the stack moved the URL itself, or only the view changed): nothing to do.
    if (top && (samePanelUrl(urlForScreen(top.screen, top.params), here()) || topShowsRoute(top))) return;
    // The screen with its logical parent under it, so its back returns to that page (KAN-164).
    const [first, ...rest] = stackForRoute(match.name, match.params, match.query);
    syncing.current = true;
    nav.resetTo(first.screen, first.params);
    for (const r of rest) nav.push(r.screen, r.params);
    syncing.current = false;
    const after = usePanelNav.getState().stack;
    settled.current = after[after.length - 1].key;
  }, [match, url]);

  // The shift has started: go on to the live page that was asked for (e.g. a deep link to one order).
  const started = useShift((st) => st.started);
  useEffect(() => {
    if (!started) return;
    const next = takeShiftTarget();
    if (next && next !== here()) replaceUrl(next);
  }, [started]);

  useEffect(
    () =>
      usePanelNav.subscribe((st) => {
        const top = st.stack[st.stack.length - 1];
        if (syncing.current || !top || top.key === settled.current || topShowsRoute(top)) return;
        const next = urlForScreen(top.screen, top.params);
        if (next && !samePanelUrl(next, here())) goUrl(next);
      }),
    [],
  );
}

function PanelScreens() {
  const stack = usePanelNav((st) => st.stack);
  const topKey = stack[stack.length - 1]?.key;
  return (
    <>
      {stack.map((r) => {
        const Screen = siteScreenFor(r.screen);
        const isTop = r.key === topKey;
        return (
          <section
            key={r.key}
            className={s.screen}
            data-screen={r.screen}
            hidden={!isTop}
            inert={!isTop}
            tabIndex={-1}
          >
            <Screen route={r} />
          </section>
        );
      })}
    </>
  );
}

/** «خروج»: ends the cookie session on the server first, like the public header does (KAN-145). */
async function logout() {
  try {
    await signOutAll();
    usePanelNav.getState().resetTo('orders');
    replaceUrl('/');
  } catch {
    toast('خروج ممکن نشد. اتصال را بررسی کنید و دوباره تلاش کنید.', 'error');
  }
}

/** Website shell of the restaurant owner's panel: dark sticky header, full-width page, normal scroll. */
export default function PanelPage() {
  const name = useRoute();
  const params = useRouter((st) => st.match?.params);
  const profile = useRestaurant((st) => st.profile);
  // Before the first screen renders: the screens fetch with the cookie-session client (idempotent).
  useState(() => {
    setPanelApi(siteRestaurantApi() as unknown as PanelApi);
    // Mock settlement figures of demo builds are labelled «نمونه»; production shows server numbers (D-157).
    setReportDisplay({ sampleNumbers: isDemo() });
  });

  useEffect(() => {
    void useRestaurant.getState().load();
  }, []);
  useUrlSync();
  useReportsPeriodUrl();
  useSettlementsAnchor();
  // Live orders, alert sound and Dokoon's messages while the shift runs (web: no native notifications).
  useShiftLive({ native: false });
  const shiftOn = useShift((st) => st.started);
  const live = useLive((st) => st.status);
  const switching = useRestaurant((st) => st.switching);

  return (
    <div data-app="restaurant" className={s.page} lang="fa" dir="rtl">
      <PanelHeader
        section={name ? sectionOf(name) : 'orders'}
        name={profile?.name}
        open={profile?.open ?? true}
        busy={switching}
        onToggle={profile ? toggleOpen : undefined}
        live={shiftOn ? live : 'idle'}
        onRetry={reconnectLive}
      />
      <div className={s.stage} id="panel-stage" data-site-panel>
        {name && panelLead(name) ? (
          <div className={s.head}>
            <h1 className={s.title}>{panelTitle(name, params)}</h1>
            <p className={s.lead}>{panelLead(name)}</p>
          </div>
        ) : name ? (
          <h1 className="visually-hidden">{panelTitle(name, params)}</h1>
        ) : null}
        <ReportsExtras />
        <PanelScreens />
      </div>
      <PrintHost />
      <PanelOverlayHost onLogout={() => void logout()} />
    </div>
  );
}

/** Site-only parts of the reports page (KAN-170): shown while its screen is the one on top. */
function ReportsExtras() {
  const top = usePanelNav((st) => st.stack[st.stack.length - 1]?.screen);
  return top === 'reports' ? <ReportExport /> : null;
}

function useRoute() {
  const name = useRouter((st) => st.match?.name);
  return name && isPanelRoute(name) ? name : null;
}
