import { Icon } from '@/components/primitives/Icon';
import { Logo } from '@/components/primitives/Logo';
import { toFaDigits } from '@/lib/format';
import { AsyncView } from '../../components/AsyncView/AsyncView';
import { useContent } from '../../lib/publicData';
import type { RouteName } from '../../router/routes';
import { SiteLink } from '../../router/SiteLink';
import { ContentBody } from './ContentBody';
import { StaticPage } from './StaticPage';
import s from './static.module.css';
import { BRAND } from '@/brand';

const EMPTY = { art: 'dk-cafe', title: 'به‌زودی', text: `معرفی ${BRAND.name} به‌زودی منتشر می‌شود.` };

/** The design's rows (prototype-site `aboutRows`), with its icons. */
const ROWS: { title: string; sub: string; d: string; to: RouteName; query?: Record<string, string> }[] = [
  {
    title: 'قوانین و مقررات',
    sub: `شرایط استفاده از ${BRAND.name}`,
    d: 'M7 3h8l4 4v14H7zM15 3v4h4M10 12h6M10 16h6',
    to: 'terms',
  },
  {
    title: 'حریم خصوصی',
    sub: 'اطلاعاتی که نگه می‌داریم',
    d: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3',
    to: 'privacy',
  },
  {
    title: 'سیاست کوکی',
    sub: 'کوکی‌های سایت',
    d: 'M12 3a9 9 0 1 0 9 9 3 3 0 0 1-3-3 3 3 0 0 1-3-3 3 3 0 0 1-3-3zM9 10h.01M14 15h.01M9 16h.01',
    to: 'cookies',
  },
  {
    title: 'شبکه‌های اجتماعی',
    sub: 'ما را دنبال کنید',
    d: 'M7 12a2 2 0 1 0 0 .01M17 6a2 2 0 1 0 0 .01M17 18a2 2 0 1 0 0 .01M9 11l6-4M9 13l6 4',
    to: 'social',
  },
  {
    title: 'ثبت‌نام رستوران',
    sub: 'رستوران خود را اضافه کنید',
    d: 'M4 10l1-5h14l1 5M5 10v9h14v-9',
    to: 'apply',
    query: { kind: 'restaurant' },
  },
  {
    title: 'همکاری با پیک',
    sub: 'درآمد داشته باشید',
    d: 'M6 18a3 3 0 1 0 0-.01M18 18a3 3 0 1 0 0-.01M6 18l4-8h5l3 8M10 10l-1-3',
    to: 'apply',
    query: { kind: 'courier' },
  },
];

/** `/about` (KAN-141; design «درباره ما و قوانین», KAN-189): logo and version, the server's text, the rows. */
export default function AboutPage() {
  const content = useContent('about');
  return (
    <StaticPage title="درباره ما و قوانین">
      <div className={s.brand}>
        <Logo height={32} />
        <small>نسخه {toFaDigits(__APP_VERSION__)}</small>
      </div>
      <AsyncView loading="page" state={content} isEmpty={(data) => !data.body} empty={EMPTY}>
        {(data) => <ContentBody body={data.body ?? ''} />}
      </AsyncView>
      <ul className={s.rows} aria-label="بیشتر">
        {ROWS.map((r) => (
          <li key={r.title}>
            <SiteLink to={r.to} query={r.query} className={s.row}>
              <span className={s.rowIcon}>
                <Icon d={r.d} />
              </span>
              <span className={s.rowText}>
                <b>{r.title}</b>
                <small>{r.sub}</small>
              </span>
              <Icon name="forward" size={20} className={s.rowGo} />
            </SiteLink>
          </li>
        ))}
      </ul>
    </StaticPage>
  );
}
