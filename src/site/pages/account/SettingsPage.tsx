import { useState } from 'react';
import type { Settings } from '@/api/types';
import { unwrap } from '@/api/useApi';
import { Button } from '@/components/base/Button';
import { FilterChip } from '@/components/library/FilterChip';
import { InfoList } from '@/components/library/InfoList';
import { ToggleRow } from '@/components/library/ToggleRow';
import { toast } from '@/ui/toast';
import { siteApi, signOutAll } from '../../auth/session';
import { AsyncView } from '../../components/AsyncView/AsyncView';
import { openCookieSettings } from '../../components/CookieBanner/CookieBanner';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { useCityChoice } from '../../lib/cityChoice';
import { useSiteQuery } from '../../lib/useSiteQuery';
import { useSiteTheme } from '../../theme/useSiteTheme';
import { SiteConfirm } from '../../overlay/SiteConfirm';
import { closeOverlay, openOverlay, replace, useRouter } from '../../router/router';
import { overlayOf } from '../../router/routes';
import s from './account.module.css';
import { BRAND } from '@/brand';

const NOTIFY: { key: keyof Settings; title: string; sub: string }[] = [
  { key: 'notifyOrders', title: 'وضعیت سفارش', sub: 'پذیرش، آماده‌سازی و تحویل سفارش' },
  { key: 'notifyPromos', title: 'تخفیف‌ها و پیشنهادها', sub: 'کدهای تخفیف و جشنواره‌ها' },
  { key: 'notifyNews', title: `اخبار ${BRAND.name}`, sub: 'رستوران‌های جدید و تغییرات' },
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

/** The design's «عمومی» section: the visitor's city (same choice as the header) and the language. */
function GeneralSection() {
  const { list, current, setCity } = useCityChoice();
  return (
    <>
      <h2 className={s.h}>عمومی</h2>
      <div className={s.group}>
        <h3 className={s.sub}>شهر</h3>
        <p className={s.note}>شهر فعلی برای نمایش رستوران‌ها</p>
        <div role="group" aria-label="شهر" className={s.chips}>
          {list.map((c) => (
            <FilterChip
              key={c.id}
              label={c.name}
              selected={c.id === current?.id}
              onPick={() => setCity(c.id)}
            />
          ))}
        </div>
        <InfoList rows={[{ label: 'زبان', value: 'فارسی' }]} />
      </div>
    </>
  );
}

/**
 * `/account/settings` (KAN-158, screen-specs §6; design parity KAN-187): «نمایش» (dark mode, D-188),
 * notification preferences (`/me/settings`), «عمومی» (city, language), the cookie settings and delete
 * account. The design's error-page previews are a design review aid and are not built.
 */
export default function SettingsPage() {
  const data = useSiteQuery(() => unwrap(siteApi().GET('/me/settings')), []);
  const overlay = useRouter((st) => overlayOf(st.match?.query));
  const { theme, toggle } = useSiteTheme();
  return (
    <PageContainer className={`${s.page} ${s.narrow}`}>
      <h1 className={s.title}>تنظیمات</h1>
      <h2 className={s.h}>نمایش</h2>
      <div className={s.group}>
        <ToggleRow title="حالت تیره" sub="رنگ‌های تیره برای شب" on={theme === 'dark'} onFlip={toggle} />
      </div>
      <h2 className={s.h}>اعلان‌ها</h2>
      <AsyncView loading="page" state={data} empty={{ title: '' }}>
        {(prefs) => <NotifyToggles initial={prefs} />}
      </AsyncView>
      <GeneralSection />
      <h2 className={s.h}>حریم خصوصی</h2>
      <p className={s.note}>کوکی‌های ضروری همیشه فعال‌اند؛ کوکی‌های تحلیلی فقط با اجازه‌ی شما.</p>
      <Button variant="secondary" onClick={openCookieSettings}>
        تنظیمات کوکی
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
