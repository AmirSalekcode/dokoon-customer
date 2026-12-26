import { MenuList, type MenuItemVM } from '@/components/library/MenuList';
import { ICONS } from '@/components/primitives/Icon';
import { Logo } from '@/components/primitives/Logo';
import { formatPhone, toFaDigits } from '@/lib/format';
import { useSiteSession } from '../../auth/session';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { go, openOverlay } from '../../router/router';
import s from './account.module.css';
import { BRAND } from '@/brand';

/** The design's menu icons (prototype-site, account `MI`). */
const MI = {
  orders: 'M7 3h10a1 1 0 0 1 1 1v17l-3-2-3 2-3-2-3 2V4a1 1 0 0 1 1-1zM9 8h6M9 12h6',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1',
  out: 'M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4M16 8l4 4-4 4M20 12H9',
  gift: 'M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-2 0-4-1-4-3s3-2 4 3zM12 7c2 0 4-1 4-3s-3-2-4 3z',
  help: 'M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v5H5a1 1 0 0 1-1-1zM20 14h-3v5h2a1 1 0 0 0 1-1zM17 19c0 1.5-2 2-5 2',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
};

/**
 * `/account` (KAN-158, screen-specs §6; design parity KAN-187): profile card, the design's grouped menu
 * with badges from the session user, and the version under the logo. Wallet is out of scope (open
 * decision), so it is not shown.
 */
export default function AccountPage() {
  const user = useSiteSession((st) => st.user);
  const unread = user?.unreadNotifications ?? 0;
  const active = user?.activeOrders ?? 0;
  const item = (id: string, label: string, d: string, onPick: () => void, badge?: string): MenuItemVM => ({
    id,
    label,
    d,
    onPick,
    badge,
  });
  const groups = [
    {
      id: 'mine',
      items: [
        item(
          'orders',
          'سفارش‌ها',
          MI.orders,
          () => go('orders'),
          active ? `${toFaDigits(active)} فعال` : undefined,
        ),
        item('favs', 'علاقه‌مندی‌ها', ICONS.heart, () => go('favs')),
        item('addresses', 'آدرس‌های من', ICONS.pin, () => go('addresses')),
      ],
    },
    {
      id: 'app',
      items: [
        item('notifs', 'اعلان‌ها', MI.bell, () => go('notifs'), unread ? toFaDigits(unread) : undefined),
        item('promos', 'کدهای تخفیف', ICONS.tag, () => go('promos')),
        item('settings', 'تنظیمات', MI.gear, () => go('settings')),
      ],
    },
    {
      id: 'help',
      items: [
        item('invite', 'دعوت از دوستان', MI.gift, () => go('invite'), 'هدیه'),
        item('support', 'پشتیبانی و پرسش‌های متداول', MI.help, () => go('support')),
      ],
    },
    {
      id: 'about',
      items: [
        item('about', 'درباره ما و قوانین', ICONS.info, () => go('about')),
        item('rateapp', `امتیاز دادن به ${BRAND.name}`, MI.star, () => go('rateapp')),
      ],
    },
    {
      id: 'out',
      items: [{ ...item('logout', 'خروج از حساب', MI.out, () => openOverlay('dlg', 'logout')), out: true }],
    },
  ];
  const name = user?.name?.trim() || `کاربر ${BRAND.name}`;
  return (
    <PageContainer className={`${s.page} ${s.narrow}`}>
      <h1 className={s.title}>حساب کاربری</h1>
      <div className={s.profile}>
        <span className={s.avatar} aria-hidden="true">
          {name.charAt(0)}
        </span>
        <div className={s.who}>
          <h2 className={s.whoName}>{name}</h2>
          {user?.phone ? <p className={s.note}>{formatPhone(user.phone)}</p> : null}
        </div>
        <button type="button" className={s.edit} onClick={() => go('editprof')}>
          ویرایش
        </button>
      </div>
      <nav className={s.menu} aria-label="حساب کاربری">
        <MenuList groups={groups} />
      </nav>
      <div className={s.version}>
        <Logo height={28} />
        <small>نسخه {toFaDigits(__APP_VERSION__)}</small>
      </div>
    </PageContainer>
  );
}
