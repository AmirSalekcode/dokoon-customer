import { useEffect, useRef, useState } from 'react';
import { LazyOverlayHost as PanelOverlayHost, LazyPrintHost as PrintHost } from './hosts';
import { ToastHost } from '@/components/base/Toast';
import { LoadingState } from '@/components/library/LoadingState';
import { ArtSprite } from '@/components/primitives/ArtSprite';
import { formatDecimal, formatNumber, toFaDigits } from '@/lib/format';
import { initConnectivity, initSystemBack } from '@/nav/systemBack';
import { initPanelDeepLinks } from '../native/app';
import { checkPanelConfig } from '../api/appConfig';
import { panelApi } from '../api/client';
import { usePanelSession } from '../api/session';
import { bootPanel } from '../auth/flow';
import { isPanelTab, usePanelNav, type PanelTab } from '../nav/nav';
import { useShiftLive } from './useShiftLive';
import { panelScreenFor, SHELL_SCREENS } from '../screens/registry';
import { useRestaurant } from '../state/restaurant';
import { useTerms } from '../state/terms';
import { countByTab, useOrders } from '../state/orders';
import { toggleOpen } from './openSwitch';
import { RBottomNav, type RNavItem } from '@/components/library/RBottomNav';
import { TermsPage } from '../screens/terms/TermsScreen';
import { RHeader } from './RHeader';
import s from './PanelShell.module.css';

const NAV: RNavItem<PanelTab>[] = [
  {
    key: 'orders',
    label: 'سفارش‌ها',
    d: 'M7 3h10a1 1 0 0 1 1 1v17l-3-2-3 2-3-2-3 2V4a1 1 0 0 1 1-1zM9 8h6M9 12h6',
  },
  { key: 'menu', label: 'منو', d: 'M5 4v7a3 3 0 0 0 3 3v6M8 4v6M11 4v7a3 3 0 0 1-3 3M17 4c-2 1-3 4-3 7h3v9' },
  { key: 'reports', label: 'گزارش', d: 'M5 20V11M12 20V5M19 20v-7' },
  { key: 'account', label: 'حساب', d: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21a8 8 0 0 1 16 0' },
];

/** The config check never holds the panel longer than this (a slow server must not block orders). */
const CONFIG_WAIT_MS = 3000;

/** Renders the stack; lower screens stay mounted (hidden + inert) so back returns exactly. */
function PanelScreenHost() {
  const stack = usePanelNav((st) => st.stack);
  const topKey = stack[stack.length - 1]?.key;
  const lastTop = useRef(topKey);
  useEffect(() => {
    if (lastTop.current === topKey) return;
    lastTop.current = topKey;
    document.querySelector<HTMLElement>(`[data-route-key="${topKey}"]`)?.focus({ preventScroll: true });
  }, [topKey]);
  return (
    <>
      {stack.map((r) => {
        const Screen = panelScreenFor(r.screen);
        const isTop = r.key === topKey;
        return (
          <main
            key={r.key}
            className={s.screen}
            data-route-key={r.key}
            data-screen={r.screen}
            hidden={!isTop}
            inert={!isTop}
            tabIndex={-1}
          >
            <Screen route={r} />
          </main>
        );
      })}
    </>
  );
}

/**
 * Restaurant app shell (KAN-58): business header + 4-tab navigation (bottom bar < 720, side rail ≥ 720),
 * stack with exact back (Android back, «press again to exit»), open/closed switch, full-page errors,
 * startup `GET /app/config` (maintenance / forced update).
 */
export function PanelShell() {
  const top = usePanelNav((st) => st.stack[st.stack.length - 1]);
  const stackLen = usePanelNav((st) => st.stack.length);
  const resetTo = usePanelNav((st) => st.resetTo);
  const profile = useRestaurant((st) => st.profile);
  const switching = useRestaurant((st) => st.switching);
  // Overlays (new-order alert, prep, reasons) and the receipt exist only after sign-in: the login page never loads them.
  const signedIn = usePanelSession((st) => !!st.accessToken);
  const [booted, setBooted] = useState(false);
  // D-250: before any other screen (also the shift screen) until the current partner terms are accepted.
  // Until the admin publishes a text there is no version to accept, so nothing may hold the restaurant back.
  const noTermsYet = useTerms((st) => st.status === 'ready' && !st.terms?.version);
  const termsGate = signedIn && profile?.termsAccepted === false && !noTermsYet;
  const newCount = useOrders((st) => countByTab(st.byId).new);
  // Badge on the orders tab = number of new orders (screen specs §2).
  const navItems = NAV.map((it) =>
    it.key === 'orders' && newCount
      ? { ...it, badge: toFaDigits(newCount), badgeLabel: `${toFaDigits(newCount)} سفارش جدید` }
      : it,
  );

  useShiftLive();

  useEffect(() => {
    const a = initSystemBack(usePanelNav);
    const b = initConnectivity(usePanelNav);
    const c = initPanelDeepLinks();
    return () => {
      a();
      b();
      c();
    };
  }, []);

  useEffect(() => {
    let alive = true;
    const wait = new Promise<null>((r) => setTimeout(() => r(null), CONFIG_WAIT_MS));
    void Promise.race([checkPanelConfig(panelApi(), __APP_VERSION__), wait]).then((block) => {
      if (!alive) return;
      if (block) usePanelNav.getState().resetTo('error', { kind: block });
      else bootPanel();
      setBooted(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  const onShell = stackLen === 1 && SHELL_SCREENS.includes(top.screen);

  return (
    <div className={[s.frame, onShell && s.withNav].filter(Boolean).join(' ')} lang="fa" dir="rtl">
      <ArtSprite />
      {!booted ? (
        <div className={s.boot}>
          <LoadingState variant="list" rows={3} />
        </div>
      ) : termsGate ? (
        <main className={s.body} data-screen="terms-gate">
          <TermsPage gate />
        </main>
      ) : (
        <>
          {onShell ? (
            <div className={s.rail}>
              <RBottomNav
                label="بخش‌های رستوران"
                items={navItems}
                active={isPanelTab(top.screen) ? top.screen : 'orders'}
                onPick={(k) => resetTo(k)}
              />
            </div>
          ) : null}
          <div className={s.body}>
            {onShell && profile ? (
              <RHeader
                rest={profile.name ?? ''}
                sub={
                  profile.rating !== undefined
                    ? `امتیاز ${formatDecimal(profile.rating)} · ${formatNumber(profile.reviewCount ?? 0)} نظر`
                    : undefined
                }
                open={profile.open ?? true}
                busy={switching}
                onToggle={toggleOpen}
              />
            ) : null}
            <div className={s.stage}>
              <PanelScreenHost />
            </div>
          </div>
          {signedIn ? <PanelOverlayHost /> : null}
        </>
      )}
      <ToastHost />
      {signedIn ? <PrintHost /> : null}
    </div>
  );
}
