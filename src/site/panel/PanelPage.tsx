import { useEffect, useRef, useState } from 'react';
import { ToastHost } from '@/components/base/Toast';
import {
  panelScreenFor,
  setPanelApi,
  useRestaurant,
  usePanelNav,
  type PanelApi,
} from '@/panel/public';
import { siteRestaurantApi } from '../auth/session';
import { goUrl, useRouter } from '../router/router';
import { PanelHeader } from './PanelHeader';
import { isPanelRoute, sectionOf, targetForRoute, urlForScreen } from './panelUrls';
import './panel.css';
import s from './PanelPage.module.css';

const here = () => window.location.pathname + window.location.search;

/**
 * The panel's screens run on the site's cookie-session client; the stack the screens navigate with is kept
 * in step with the URL both ways (KAN-159): a URL resets the stack to its screen, and a screen that pushes
 * another one moves the URL (new history entry). Sub-screens without their own URL stay on their parent's.
 */
function useUrlSync() {
  const match = useRouter((st) => st.match);
  const url = useRouter((st) => st.url);
  const settled = useRef<string | null>(null);

  useEffect(() => {
    if (!match || !isPanelRoute(match.name)) return;
    const { screen, params } = targetForRoute(match.name, match.params, match.query);
    const nav = usePanelNav.getState();
    const top = nav.stack[nav.stack.length - 1];
    // Already showing it (the stack moved the URL itself): nothing to do.
    if (top && urlForScreen(top.screen, top.params) === here()) return;
    nav.resetTo(screen, params);
    settled.current = usePanelNav.getState().stack[0].key;
  }, [match, url]);

  useEffect(
    () =>
      usePanelNav.subscribe((st) => {
        const top = st.stack[st.stack.length - 1];
        if (!top || top.key === settled.current) return;
        const next = urlForScreen(top.screen, top.params);
        if (next && next !== here()) goUrl(next);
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
        const Screen = panelScreenFor(r.screen);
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

/** Website shell of the restaurant owner's panel: dark sticky header, full-width page, normal scroll. */
export default function PanelPage() {
  const name = useRoute();
  const profile = useRestaurant((st) => st.profile);
  // Before the first screen renders: the screens fetch with the cookie-session client (idempotent).
  useState(() => setPanelApi(siteRestaurantApi() as unknown as PanelApi));

  useEffect(() => {
    void useRestaurant.getState().load();
  }, []);
  useUrlSync();

  return (
    <div data-app="restaurant" className={s.page} lang="fa" dir="rtl">
      <PanelHeader section={name ? sectionOf(name) : 'orders'} name={profile?.name} />
      <div className={s.stage} id="panel-stage">
        <PanelScreens />
      </div>
      <ToastHost />
    </div>
  );
}

function useRoute() {
  const name = useRouter((st) => st.match?.name);
  return name && isPanelRoute(name) ? name : null;
}
