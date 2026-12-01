import { useEffect, useRef, useState, useSyncExternalStore, type MouseEvent } from 'react';
import { useDialogFocus } from '@/components/base/useDialogFocus';
import { Icon } from '@/components/primitives/Icon';
import { Logo } from '@/components/primitives/Logo';
import { toast } from '@/ui/toast';
import { useCart } from '@/cart/cart';
import { formatNumber, greeting } from '@/lib/format';
import { loadSession, signOutAll, useSiteSession } from '../../auth/session';
import { ACCOUNT_NAV, MAIN_NAV, type NavItem } from '../../content/nav';
import { useMediaQuery } from '../../motion/useMediaQuery';
import { SiteConfirm } from '../../overlay/SiteConfirm';
import { useOverlay } from '../../overlay/useOverlay';
import { openOverlay, replaceUrl, useRouter } from '../../router/router';
import { buildPath, safeAfter } from '../../router/routes';
import { SiteLink } from '../../router/SiteLink';
import { OfflineBanner } from '../OfflineBanner/OfflineBanner';
import { PageContainer } from '../PageContainer/PageContainer';
import s from './SiteHeader.module.css';

const onScroll = (notify: () => void) => {
  window.addEventListener('scroll', notify, { passive: true });
  return () => window.removeEventListener('scroll', notify);
};
/** The header gets its shadow once the page has moved under it. */
const useScrolled = () => useSyncExternalStore(onScroll, () => window.scrollY > 8);

/**
 * Reads who is signed in, on public pages too, so the header can greet them. Without the session cookie
 * this makes no request (auth/session).
 */
function useWhoIsIn() {
  const customer = useSiteSession((st) => st.customer);
  const owner = useSiteSession((st) => st.owner);
  const failed = useSiteSession((st) => !!st.error);
  useEffect(() => {
    if (failed) return;
    if (customer === 'unknown') void loadSession('customer');
    else if (customer === 'out' && owner === 'unknown') void loadSession('owner');
  }, [customer, owner, failed]);
  return { customer, owner };
}

/** A link inside the phone menu: the destination replaces the menu's history entry. */
function MenuLink({ item, close }: { item: NavItem; close: () => void }) {
  const follow = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const url = buildPath(item.to);
    if (url === window.location.pathname) return close();
    replaceUrl(url);
    window.scrollTo?.(0, 0);
  };
  return (
    <SiteLink to={item.to} className={s.menuLink} onClick={follow}>
      {item.label}
    </SiteLink>
  );
}

function PhoneMenu({ close }: { close: () => void }) {
  const ref = useDialogFocus<HTMLDivElement>(close);
  return (
    <>
      <div className={s.scrim} aria-hidden="true" onClick={close} />
      <div ref={ref} className={s.menu} role="dialog" aria-modal="true" aria-label="منوی سایت" tabIndex={-1}>
        <button type="button" className={s.iconButton} aria-label="بستن منو" onClick={close}>
          <Icon name="close" />
        </button>
        <nav aria-label="منوی اصلی" className={s.menuLinks}>
          {MAIN_NAV.map((item) => (
            <MenuLink key={item.to} item={item} close={close} />
          ))}
        </nav>
      </div>
    </>
  );
}

/** Greeting button with the account links (a disclosure, closed by Escape or a click elsewhere). */
function AccountMenu({ name }: { name: string }) {
  const url = useRouter((st) => st.url);
  // Remembering the page it was opened on closes it after any navigation.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === url;
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const label = name ? greeting(name) : 'حساب من';

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpenOn(null);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpenOn(null);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return (
    <div className={s.account} ref={box}>
      <button
        ref={button}
        type="button"
        className={s.accountButton}
        aria-expanded={open}
        aria-label={name ? `${label}، منوی حساب` : label}
        onClick={() => setOpenOn(open ? null : url)}
      >
        <span className={s.avatar} aria-hidden="true">
          {name ? name.trim().charAt(0) : <Icon name="user" size={20} />}
        </span>
        <span className={s.greeting}>{label}</span>
        <Icon name="chevronDown" size={16} />
      </button>
      {open ? (
        <div className={s.dropdown}>
          <p className={s.dropdownTitle}>{label}</p>
          {ACCOUNT_NAV.map((item) => (
            <SiteLink key={item.to} to={item.to} className={s.menuLink}>
              {item.label}
            </SiteLink>
          ))}
          <button
            type="button"
            className={s.menuLink}
            onClick={() => {
              setOpenOn(null);
              openOverlay('dlg', 'logout');
            }}
          >
            خروج از حساب
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** Sign-in, account or panel: always outside the phone menu (KAN-138). */
function Identity() {
  const { customer, owner } = useWhoIsIn();
  const name = useSiteSession((st) => st.user?.name ?? '');
  const url = useRouter((st) => st.url);
  const after = url.startsWith('/?') || url === '/' ? undefined : (safeAfter(url) ?? undefined);

  return (
    <>
      {owner === 'in' ? (
        <SiteLink to="panel" className={s.panel} aria-label="پنل رستوران">
          پنل
        </SiteLink>
      ) : null}
      {customer === 'in' ? <AccountMenu name={name} /> : null}
      {customer !== 'in' && owner !== 'in' ? (
        <SiteLink to="login" query={{ after }} className={s.login}>
          ورود
        </SiteLink>
      ) : null}
    </>
  );
}

function CartLink() {
  const count = useCart((st) => st.lines.reduce((sum, line) => sum + line.qty, 0));
  const label = count ? `سبد خرید، ${formatNumber(count)} مورد` : 'سبد خرید';
  return (
    <SiteLink to="cart" className={s.iconButton} aria-label={label}>
      <Icon name="bag" />
      {count ? (
        <span className={s.badge} aria-hidden="true">
          {formatNumber(count)}
        </span>
      ) : null}
    </SiteLink>
  );
}

/** «از حساب خارج می‌شوید؟» — the answer is not given until the server has ended the session. */
function LogoutDialog({ close }: { close: () => void }) {
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    setBusy(true);
    try {
      await signOutAll();
      // Replaces the dialog's history entry too, so «back» does not reopen it.
      replaceUrl('/');
      window.scrollTo?.(0, 0);
    } catch {
      toast('خروج ممکن نشد. اتصال را بررسی کنید و دوباره تلاش کنید.', 'error');
      close();
    } finally {
      setBusy(false);
    }
  };
  return (
    <SiteConfirm
      title="از حساب خارج می‌شوید؟"
      text="برای سفارش دوباره باید با شماره‌ی موبایل وارد شوید."
      confirmLabel="خروج از حساب"
      danger
      busy={busy}
      onConfirm={() => void confirm()}
      onCancel={close}
    />
  );
}

/** Sticky header of the public site (KAN-138). The restaurant panel has its own (KAN-119). */
export function SiteHeader() {
  const wide = useMediaQuery('(min-width: 1200px)');
  const scrolled = useScrolled();
  const { overlay, open, close } = useOverlay();
  const menuOpen = !wide && overlay?.kind === 'menu';
  const customer = useSiteSession((st) => st.customer);

  return (
    <header className={s.header} data-scrolled={scrolled || undefined}>
      {/* Inside the sticky header, so scrolling never hides it. */}
      <OfflineBanner />
      <PageContainer className={s.bar}>
        <SiteLink to="home" className={s.brand} aria-label="دکون، صفحه‌ی اصلی">
          <Logo height={28} />
        </SiteLink>
        {wide ? (
          <nav aria-label="منوی اصلی" className={s.nav}>
            {MAIN_NAV.map((item) => (
              <SiteLink key={item.to} to={item.to} className={s.navLink}>
                {item.label}
              </SiteLink>
            ))}
          </nav>
        ) : null}
        <span className={s.spacer} />
        <SiteLink to="search" className={s.iconButton} aria-label="جست‌وجو">
          <Icon name="search" />
        </SiteLink>
        <CartLink />
        <Identity />
        {wide ? null : (
          <button
            type="button"
            className={s.iconButton}
            aria-label="منو"
            aria-expanded={menuOpen}
            onClick={() => open('menu')}
          >
            <Icon name="menu" />
          </button>
        )}
      </PageContainer>
      {menuOpen ? <PhoneMenu close={close} /> : null}
      {overlay?.kind === 'dlg' && overlay.value === 'logout' && customer === 'in' ? (
        <LogoutDialog close={close} />
      ) : null}
    </header>
  );
}
