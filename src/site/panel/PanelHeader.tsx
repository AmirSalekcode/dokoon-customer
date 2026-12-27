import type { LiveStatus } from '@/panel/public';
import { Icon } from '@/components/primitives/Icon';
import { RestaurantLogo } from '@/components/primitives/RestaurantLogo';
import { SiteLink } from '../router/SiteLink';
import { useSiteTheme } from '../theme/useSiteTheme';
import { PANEL_MENU, type PanelSection } from './panelUrls';
import s from './PanelHeader.module.css';
import { BRAND } from '@/brand';

export interface PanelHeaderProps {
  section: PanelSection;
  /** Restaurant name once known. */
  name?: string;
  /** Open/closed switch (shown when `onToggle` is given). */
  open?: boolean;
  busy?: boolean;
  onToggle?: () => void;
  /** Live connection while the shift runs; `idle` or missing shows nothing. */
  live?: LiveStatus;
  onRetry?: () => void;
}

/** Line icons of the menu (design v2, KAN-196); reports has no shared icon, so it draws bars. */
const CHART = 'M5 20V10M12 20V4M19 20v-7';
const MENU_ICON: Record<PanelSection, { name?: 'bag' | 'grid' | 'user'; d?: string }> = {
  orders: { name: 'bag' },
  menu: { name: 'grid' },
  reports: { d: CHART },
  account: { name: 'user' },
};

const LIVE_TEXT: Record<Exclude<LiveStatus, 'idle'>, string> = {
  open: 'متصل',
  connecting: 'در حال اتصال…',
  down: 'اتصال قطع شد',
};

/**
 * The owner panel's website header (KAN-159): dark, sticky, white logo without a box. The menu is always
 * visible — on a phone it is a second row — never a hidden drawer or bottom tabs. Design parity (KAN-190):
 * a link back to the customer site and the dark switch (D-188, the same store as the site and the app).
 */
export function PanelHeader({ section, name, open, busy, onToggle, live, onRetry }: PanelHeaderProps) {
  const { theme, toggle } = useSiteTheme();
  const dark = theme === 'dark';
  return (
    <header className={s.header}>
      <div className={s.bar}>
        <SiteLink to="panel" className={s.brand} aria-label={`${BRAND.name}، سفارش‌های رستوران`}>
          <RestaurantLogo height={36} className={s.logo} />
        </SiteLink>
        <span className={s.tag}>رستوران</span>
        {name ? <span className={s.name}>{name}</span> : null}
        <span className={s.spacer} />
        {live && live !== 'idle' ? (
          <span role="status" className={s.live} data-live={live}>
            <i aria-hidden="true" />
            {LIVE_TEXT[live]}
            {live === 'down' && onRetry ? (
              <button type="button" className={s.retry} onClick={onRetry}>
                تلاش دوباره
              </button>
            ) : null}
          </span>
        ) : null}
        {onToggle ? (
          <button
            type="button"
            role="switch"
            aria-checked={!!open}
            aria-label="باز یا بسته بودن رستوران"
            aria-busy={busy || undefined}
            disabled={busy}
            className={[s.switch, open && s.on].filter(Boolean).join(' ')}
            onClick={onToggle}
          >
            <i aria-hidden="true" />
            <span aria-hidden="true">{open ? 'باز' : 'بسته'}</span>
          </button>
        ) : null}
        <button
          type="button"
          role="switch"
          aria-checked={dark}
          aria-label="حالت تیره"
          className={s.icon}
          onClick={toggle}
        >
          <Icon name={dark ? 'sun' : 'moon'} size={20} />
        </button>
        <SiteLink to="home" className={s.site}>
          سایت {BRAND.name}
        </SiteLink>
      </div>
      <nav className={s.nav} aria-label="بخش‌های پنل">
        {PANEL_MENU.map((m) => (
          <SiteLink
            key={m.section}
            to={m.to}
            className={s.link}
            aria-current={m.section === section ? 'page' : undefined}
          >
            <Icon {...MENU_ICON[m.section]} size={18} />
            {m.label}
          </SiteLink>
        ))}
      </nav>
    </header>
  );
}
