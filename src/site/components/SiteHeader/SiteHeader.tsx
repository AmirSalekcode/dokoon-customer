import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type MouseEvent } from 'react';
import { useDialogFocus } from '@/components/base/useDialogFocus';
import { Icon } from '@/components/primitives/Icon';
import { Logo } from '@/components/primitives/Logo';
import { toast } from '@/ui/toast';
import { useCart } from '@/cart/cart';
import { formatNumber } from '@/lib/format';
import { loadSession, signOutAll, useSiteSession } from '../../auth/session';
import { MAIN_NAV, type NavItem } from '../../content/nav';
import { useSiteCity } from '../../lib/city';
import { useCities } from '../../lib/publicData';
import { useMediaQuery } from '../../motion/useMediaQuery';
import { SiteConfirm } from '../../overlay/SiteConfirm';
import { useOverlay } from '../../overlay/useOverlay';
import { go, replaceUrl, useRouter } from '../../router/router';
import { buildPath, safeAfter } from '../../router/routes';
import { goSection } from '../../router/section';
import { SiteLink } from '../../router/SiteLink';
import { CtaButton } from '../CtaButton/CtaButton';
import { OfflineBanner } from '../OfflineBanner/OfflineBanner';
import s from './SiteHeader.module.css';

/** Design breakpoints (prototype-site/SiteHeader.dc.html): full nav from 1121px, search and city from 961px. */
const NAV_QUERY = '(min-width: 1121px)';
const BAR_QUERY = '(min-width: 961px)';

const onScroll = (notify: () => void) => {
  window.addEventListener('scroll', notify, { passive: true });
  return () => window.removeEventListener('scroll', notify);
};
/** The pill turns opaque with a shadow once the page has moved under it (design: after 24px). */
const useScrolled = () => useSyncExternalStore(onScroll, () => window.scrollY > 24);

/**
 * Reads who is signed in, on public pages too, so the header can name them. Without the session cookie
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

/** Cities of `GET /cities` and the visitor's choice; the first city until one is picked. */
function useCityChoice() {
  const cities = useCities();
  const { cityId, setCity } = useSiteCity();
  const list = (cities.data ?? []).flatMap((c) => (c.id && c.name ? [{ id: c.id, name: c.name }] : []));
  const current = list.find((c) => c.id === cityId) ?? list[0];
  return { list, current, setCity };
}

/** «شهرضا ▾»: the city pill with its list (a disclosure, closed by Escape or a click elsewhere). */
function CityPicker() {
  const { list, current, setCity } = useCityChoice();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  if (!current) return null;
  return (
    <div className={s.city} ref={box}>
      <button
        ref={button}
        type="button"
        className={s.cityButton}
        aria-expanded={open}
        aria-label={`انتخاب شهر، ${current.name}`}
        onClick={() => setOpen(!open)}
      >
        <Icon name="pin" size={18} />
        {current.name}
        <Icon name="chevronDown" size={16} />
      </button>
      {open ? (
        <ul className={s.cityList} aria-label="شهرها">
          {list.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className={s.cityOption}
                aria-pressed={c.id === current.id}
                onClick={() => {
                  setCity(c.id);
                  setOpen(false);
                  button.current?.focus();
                }}
              >
                {c.name}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** City chips inside the phone panel. */
function CityChips() {
  const { list, current, setCity } = useCityChoice();
  if (!current) return null;
  return (
    <ul className={s.chips} aria-label="شهرها">
      {list.map((c) => (
        <li key={c.id}>
          <button
            type="button"
            className={s.chip}
            aria-pressed={c.id === current.id}
            onClick={() => setCity(c.id)}
          >
            {c.name}
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * «جست‌وجوی رستوران یا غذا» + «جست‌وجو»: opens the restaurant list filtered by the text, as in the design
 * (D-191, `GET /restaurants?q=`, contract note 55).
 */
function HeaderSearch({ inMenu }: { inMenu?: boolean }) {
  const [text, setText] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const q = text.trim();
    if (!q) return;
    if (inMenu) {
      replaceUrl(buildPath('restaurants', {}, { q }));
      window.scrollTo?.(0, 0);
    } else go('restaurants', {}, { q });
    setText('');
  };
  return (
    <form role="search" className={s.search} onSubmit={submit}>
      <Icon name="search" size={20} />
      <input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="جست‌وجوی رستوران یا غذا"
        aria-label="جست‌وجو"
        enterKeyHint="search"
      />
      <button type="submit" className={s.searchButton}>
        جست‌وجو
      </button>
    </form>
  );
}

/** A link inside the phone panel: the destination replaces the menu's history entry. */
function MenuLink({ item, close }: { item: NavItem; close: () => void }) {
  const follow = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const url = buildPath(item.to);
    if (url === window.location.pathname) close();
    else {
      replaceUrl(url);
      window.scrollTo?.(0, 0);
    }
    if (item.section) goSection(item.section);
  };
  return (
    <SiteLink to={item.to} section={item.section} className={s.menuLink} onClick={follow}>
      {item.label}
    </SiteLink>
  );
}

/** Panel under the pill on narrow screens: search, city chips and the links (design ≤960px). */
function PhonePanel({ close }: { close: () => void }) {
  const ref = useDialogFocus<HTMLDivElement>(close);
  return (
    <>
      <div className={s.scrim} aria-hidden="true" onClick={close} />
      <div ref={ref} className={s.panel} role="dialog" aria-modal="true" aria-label="منوی سایت" tabIndex={-1}>
        <HeaderSearch inMenu />
        <CityChips />
        <nav aria-label="منوی اصلی" className={s.menuLinks}>
          {MAIN_NAV.map((item) => (
            <MenuLink key={item.label} item={item} close={close} />
          ))}
        </nav>
      </div>
    </>
  );
}

/** Inline navigation with the design's sliding highlight under the hovered link. */
function MainNav() {
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);
  const show = (e: { currentTarget: HTMLElement }) =>
    setPill({ left: e.currentTarget.offsetLeft, width: e.currentTarget.offsetWidth });
  return (
    <nav aria-label="منوی اصلی" className={s.nav} onMouseLeave={() => setPill(null)}>
      <span
        className={s.navPill}
        aria-hidden="true"
        data-on={pill ? '' : undefined}
        style={pill ? { left: pill.left, width: pill.width } : undefined}
      />
      {MAIN_NAV.map((item) => (
        <SiteLink
          key={item.label}
          to={item.to}
          section={item.section}
          className={s.navLink}
          onMouseEnter={show}
          onFocus={show}
          onBlur={() => setPill(null)}
        >
          {item.label}
        </SiteLink>
      ))}
    </nav>
  );
}

/** «ورود / ثبت‌نام», the signed-in customer's name (to the account page) or the owner's panel. */
function Identity() {
  const { customer, owner } = useWhoIsIn();
  const name = useSiteSession((st) => st.user?.name?.trim() ?? '');
  const url = useRouter((st) => st.url);
  const after = url.startsWith('/?') || url === '/' ? undefined : (safeAfter(url) ?? undefined);

  return (
    <>
      {owner === 'in' ? (
        <SiteLink to="panel" className={s.owner} aria-label="پنل رستوران">
          پنل
        </SiteLink>
      ) : null}
      {customer === 'in' ? (
        <span className={s.cta}>
          <CtaButton href={buildPath('account')}>{name || 'حساب کاربری'}</CtaButton>
        </span>
      ) : null}
      {customer !== 'in' && owner !== 'in' ? (
        <span className={s.cta}>
          <CtaButton href={buildPath('login', {}, { after })}>ورود / ثبت‌نام</CtaButton>
        </span>
      ) : null}
    </>
  );
}

function CartLink() {
  const count = useCart((st) => st.lines.reduce((sum, line) => sum + line.qty, 0));
  const label = count ? `سبد خرید، ${formatNumber(count)} مورد` : 'سبد خرید';
  return (
    <SiteLink to="cart" className={s.cart} aria-label={label}>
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

/**
 * Floating header of the public site (KAN-138, design parity KAN-181 / D-190): logo, city, search, nav,
 * cart and sign-in in one pill. The restaurant panel has its own (KAN-119).
 */
export function SiteHeader() {
  const wide = useMediaQuery(NAV_QUERY);
  const roomy = useMediaQuery(BAR_QUERY);
  const scrolled = useScrolled();
  const { overlay, open, close } = useOverlay();
  const menuOpen = !wide && overlay?.kind === 'menu';
  const customer = useSiteSession((st) => st.customer);

  return (
    <header className={s.header} data-scrolled={scrolled || undefined}>
      {/* Inside the sticky header, so scrolling never hides it. */}
      <OfflineBanner />
      <div className={s.frame}>
        <div className={s.bar}>
          <SiteLink to="home" className={s.brand} aria-label="دکون، صفحه‌ی اصلی">
            <Logo height={32} />
          </SiteLink>
          {roomy ? <CityPicker /> : null}
          {roomy ? <HeaderSearch /> : <span className={s.spacer} />}
          {wide ? <MainNav /> : null}
          <CartLink />
          <Identity />
          {wide ? null : (
            <button
              type="button"
              className={s.menuButton}
              aria-label="منو"
              aria-expanded={menuOpen}
              onClick={() => (menuOpen ? close() : open('menu'))}
            >
              <Icon name="menu" />
            </button>
          )}
        </div>
        {menuOpen ? <PhonePanel close={close} /> : null}
      </div>
      {overlay?.kind === 'dlg' && overlay.value === 'logout' && customer === 'in' ? (
        <LogoutDialog close={close} />
      ) : null}
    </header>
  );
}
