import { useState, type MouseEvent, type ReactNode } from 'react';
import { Logo } from '@/components/primitives/Logo';
import { useAdminSession } from '../auth/session';
import { CityPicker } from '../components/CityPicker';
import { NAV_ICONS, navFor, navTitle } from '../nav/nav';
import { ChangePasswordDialog } from '../pages/ChangePasswordDialog';
import { pathOf, useAdminRouter } from '../router/router';
import { PauseBanner } from './PauseBanner';
import { AccountMenu, roleLabel } from './AccountMenu';
import s from './AdminShell.module.css';
import { useDrawer } from './useDrawer';

const DRAWER_ID = 'admin-nav';

/**
 * The frame every signed-in admin screen lives in (KAN-211): the menu from the one nav config, filtered by
 * role — a fixed sidebar from 1024px, a drawer below that — and a header with the page title, the super
 * admin's city switcher and the account menu. Light only, tokens only.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const me = useAdminSession((st) => st.me);
  const { route } = useAdminRouter();
  const { open, ref, openDrawer, close, navigate } = useDrawer();
  const [changing, setChanging] = useState(false);
  if (!me) return null;

  const here = route ? navTitle(route) : null;
  const follow = (url: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(url);
  };
  const cityLabel = me.role === 'super' ? 'همه‌ی شهرها' : (me.city?.name ?? '');

  return (
    <div className={s.shell}>
      <div
        ref={ref}
        id={DRAWER_ID}
        className={`${s.sb} ${open ? s.open : ''}`}
        {...(open ? { role: 'dialog', 'aria-modal': true, 'aria-label': 'منوی اصلی' } : {})}
      >
        <div className={s.sbs}>
          <div className={s.sbc}>
            <div className={s.sbh}>
              <Logo className={s.logo} height={26} />
              <button type="button" className={s.x} aria-label="بستن منو" onClick={close}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
            <nav className={s.sbn} aria-label="منوی اصلی">
              {navFor(me.role).map((g) => (
                <div key={g.title} className={s.mg}>
                  <b className={s.mt}>{g.title}</b>
                  {g.items.map((i) => {
                    const url = pathOf(i.route);
                    return (
                      <a
                        key={i.key}
                        href={url}
                        className={s.mi}
                        aria-current={
                          route === i.route || (route && i.also?.includes(route)) ? 'page' : undefined
                        }
                        onClick={follow(url)}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d={NAV_ICONS[i.icon]} />
                        </svg>
                        <span>{i.label}</span>
                      </a>
                    );
                  })}
                </div>
              ))}
            </nav>
            <div className={s.sbf}>
              <span className={`${s.rl} ${me.role === 'city' ? s.rlCity : ''}`}>{roleLabel(me)}</span>
              <span className={s.mu2}>{cityLabel}</span>
            </div>
          </div>
        </div>
      </div>
      <div className={`${s.scrim} ${open ? s.open : ''}`} onClick={close} aria-hidden="true" />

      <div className={s.mn} inert={open}>
        <header className={s.top}>
          <button
            type="button"
            className={s.hb}
            aria-label="باز کردن منو"
            aria-expanded={open}
            aria-controls={DRAWER_ID}
            onClick={openDrawer}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
          <div className={s.crumb}>
            {here ? <span className={s.mu}>{here.group}</span> : null}
            <h1 className={s.title}>{here?.label ?? 'پنل مدیریت'}</h1>
          </div>
          <div className={s.tsp} />
          {me.role === 'super' ? <CityPicker /> : null}
          <AccountMenu me={me} onChangePassword={() => setChanging(true)} />
        </header>
        <PauseBanner />
        <main className={s.pg} id="main">
          {children}
        </main>
      </div>
      {changing ? <ChangePasswordDialog onClose={() => setChanging(false)} /> : null}
    </div>
  );
}
