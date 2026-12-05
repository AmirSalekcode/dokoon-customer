import { useState } from 'react';
import type { Settings } from '@/api/types';
import { unwrap } from '@/api/useApi';
import { Button } from '@/components/base/Button';
import { ToggleRow } from '@/components/library/ToggleRow';
import { writeStorage } from '@/lib/storage';
import { toast } from '@/ui/toast';
import { siteApi, signOutAll } from '../../auth/session';
import { AsyncView } from '../../components/AsyncView/AsyncView';
import { SITE_CONSENT_KEY } from '../../components/CookieBanner/CookieBanner';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { useSiteQuery } from '../../lib/useSiteQuery';
import { SiteConfirm } from '../../overlay/SiteConfirm';
import { closeOverlay, openOverlay, replace, useRouter } from '../../router/router';
import { overlayOf } from '../../router/routes';
import s from './account.module.css';

const NOTIFY: { key: keyof Settings; title: string; sub: string }[] = [
  { key: 'notifyOrders', title: 'وضعیت سفارش', sub: 'پذیرش، آماده‌سازی و رسیدن پیک' },
  { key: 'notifyPromos', title: 'تخفیف‌ها و پیشنهادها', sub: 'کدهای تخفیف و جشنواره‌ها' },
  { key: 'notifyNews', title: 'اخبار دکون', sub: 'رستوران‌های جدید و تغییرات' },
];

function NotifyToggles({ initial }: { initial: Settings }) {
  const [prefs, setPrefs] = useState(initial);
  const flip = async (key: keyof Settings) => {
    const before = prefs;
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    try {
      const { error } = await siteApi().PUT('/me/settings', { body: next });
      if (error !== undefined) throw error;
    } catch {
      setPrefs(before);
      toast('ذخیره نشد. دوباره تلاش کنید.', 'error');
    }
  };
  return (
    <div className={s.group}>
      {NOTIFY.map((n) => (
        <ToggleRow
          key={n.key}
          title={n.title}
          sub={n.sub}
          on={!!prefs[n.key]}
          onFlip={() => void flip(n.key)}
        />
      ))}
    </div>
  );
}

async function deleteAccount() {
  closeOverlay();
  try {
    const { error } = await siteApi().DELETE('/me');
    if (error !== undefined) throw error;
    await signOutAll().catch(() => undefined);
    replace('home');
    toast('حساب شما حذف شد', 'success');
  } catch {
    toast('حذف حساب انجام نشد. دوباره تلاش کنید.', 'error');
  }
}

/**
 * `/account/settings` (KAN-158, screen-specs §6): notification preferences (`/me/settings`), the cookie
 * notice, delete account. The site is light only (rule 1 of the site), so there is no theme switch; the
 * app's dev-only error previews and map choice are not on the site.
 */
export default function SettingsPage() {
  const data = useSiteQuery(() => unwrap(siteApi().GET('/me/settings')), []);
  const overlay = useRouter((st) => overlayOf(st.match?.query));
  return (
    <PageContainer className={`${s.page} ${s.narrow}`}>
      <h1 className={s.title}>تنظیمات</h1>
      <h2 className={s.h}>اعلان‌ها</h2>
      <AsyncView state={data} empty={{ title: '' }}>
        {(prefs) => <NotifyToggles initial={prefs} />}
      </AsyncView>
      <h2 className={s.h}>حریم خصوصی</h2>
      <p className={s.note}>سایت فقط کوکی‌های ضروری را به کار می‌برد.</p>
      <Button
        variant="secondary"
        onClick={() => {
          writeStorage(SITE_CONSENT_KEY, '');
          toast('اطلاعیه‌ی کوکی دوباره نشان داده می‌شود');
        }}
      >
        نمایش دوباره‌ی اطلاعیه‌ی کوکی
      </Button>
      <h2 className={s.h}>حساب</h2>
      <Button variant="danger" onClick={() => openOverlay('delconfirm', 'account')}>
        حذف حساب کاربری
      </Button>
      {overlay?.kind === 'delconfirm' && overlay.value === 'account' ? (
        <SiteConfirm
          title="حذف حساب کاربری؟"
          text="حساب شما غیرفعال و اطلاعاتتان پس از مهلت قانونی پاک می‌شود. این کار برگشت‌پذیر نیست."
          confirmLabel="حذف حساب"
          danger
          onConfirm={() => void deleteAccount()}
          onCancel={closeOverlay}
        />
      ) : null}
    </PageContainer>
  );
}
