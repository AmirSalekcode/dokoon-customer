import { ListRow } from '@/components/library/ListRow';
import { ICONS } from '@/components/primitives/Icon';
import { formatPhone, greeting, toFaDigits } from '@/lib/format';
import { useSiteSession } from '../../auth/session';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { go, openOverlay } from '../../router/router';
import type { RouteName } from '../../router/routes';
import s from './account.module.css';

const BELL = 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0';
const STAR = 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z';

/**
 * `/account` (KAN-158, screen-specs §6): the customer's hub. Wallet is out of scope (open decision), so it
 * is not shown.
 */
export default function AccountPage() {
  const user = useSiteSession((st) => st.user);
  const unread = user?.unreadNotifications ?? 0;
  const rows: { title: string; sub?: string; d: string; to: RouteName; badge?: string }[] = [
    { title: 'ویرایش پروفایل', sub: 'نام و شماره‌ی موبایل', d: ICONS.user, to: 'editprof' },
    { title: 'سفارش‌ها', d: ICONS.bag, to: 'orders' },
    { title: 'آدرس‌های من', d: ICONS.pin, to: 'addresses' },
    { title: 'علاقه‌مندی‌ها', sub: 'رستوران‌های محبوب', d: ICONS.heart, to: 'favs' },
    { title: 'کدهای تخفیف', d: ICONS.tag, to: 'promos' },
    { title: 'اعلان‌ها', d: BELL, to: 'notifs', badge: unread ? toFaDigits(unread) : undefined },
    { title: 'دعوت از دوستان', d: ICONS.share, to: 'invite' },
    { title: 'امتیاز به اپ', d: STAR, to: 'rateapp' },
    { title: 'تنظیمات', d: ICONS.info, to: 'settings' },
    { title: 'پشتیبانی', d: ICONS.phone, to: 'support' },
  ];
  return (
    <PageContainer className={`${s.page} ${s.narrow}`}>
      <div className={s.hello}>
        <h1 className={s.title}>{user?.name ? greeting(user.name) : 'حساب من'}</h1>
        {user?.phone ? <p className={s.note}>{formatPhone(user.phone)}</p> : null}
      </div>
      <ul className={s.list} aria-label="حساب من">
        {rows.map((r) => (
          <li key={r.to}>
            <ListRow title={r.title} sub={r.sub} d={r.d} badge={r.badge} onTap={() => go(r.to)} />
          </li>
        ))}
      </ul>
      <button type="button" className={s.link} onClick={() => openOverlay('dlg', 'logout')}>
        خروج از حساب
      </button>
    </PageContainer>
  );
}
