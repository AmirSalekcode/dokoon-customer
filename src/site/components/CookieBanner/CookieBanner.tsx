import { useState } from 'react';
import { useDialogFocus } from '@/components/base/useDialogFocus';
import { ToggleRow } from '@/components/library/ToggleRow';
import { safeUrl } from '@/site/lib/safeUrl';
import { toast } from '@/ui/toast';
import { useConsent } from '../../consent/consent';
import { closeOverlay, openOverlay, useRouter } from '../../router/router';
import { overlayOf } from '../../router/routes';
import { CtaButton } from '../CtaButton/CtaButton';
import s from './CookieBanner.module.css';

export { SITE_CONSENT_KEY } from '../../consent/consent';

export interface CookieBannerProps {
  title: string;
  text: string;
  /** The cookie policy. */
  more?: { label: string; href: string };
}

/** The settings dialog is the `?dlg=cookies` overlay, so «back» closes it (rule 6). */
const useSettingsOpen = () =>
  useRouter((st) => {
    const o = overlayOf(st.match?.query);
    return o?.kind === 'dlg' && o.value === 'cookies';
  });

export const openCookieSettings = () => openOverlay('dlg', 'cookies');

/** The design's cookie art (prototype-site/CookieBanner.dc.html). */
function CookieArt() {
  return (
    <svg className={s.art} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <circle cx="50" cy="50" r="40" fill="var(--warning)" />
      <g fill="var(--brand-dark)">
        <circle cx="36" cy="38" r="6" />
        <circle cx="60" cy="34" r="5" />
        <circle cx="58" cy="62" r="7" />
        <circle cx="38" cy="64" r="4.5" />
      </g>
    </svg>
  );
}

/**
 * Cookie banner (KAN-132 → KAN-183, D-189 overrides D-160): «قبول همه», «فقط ضروری» or «تنظیمات».
 * Non-blocking; shown until a choice is stored, and hidden while the settings dialog is open.
 */
export function CookieBanner({ title, text, more }: CookieBannerProps) {
  const choice = useConsent((st) => st.choice);
  const choose = useConsent((st) => st.choose);
  const settingsOpen = useSettingsOpen();
  if (choice || settingsOpen) return null;
  const href = safeUrl(more?.href);
  return (
    <div className={s.banner} role="dialog" aria-modal="false" aria-label={title}>
      <CookieArt />
      <div className={s.body}>
        <b className={s.title}>{title}</b>
        <p className={s.text}>
          {text}{' '}
          {more && href ? (
            <a className={s.more} href={href}>
              {more.label}
            </a>
          ) : null}
        </p>
      </div>
      <div className={s.actions}>
        <CtaButton onClick={() => choose('all')}>قبول همه</CtaButton>
        <CtaButton tone="soft" onClick={() => choose('necessary')}>
          فقط ضروری
        </CtaButton>
        <CtaButton tone="soft" onClick={openCookieSettings}>
          تنظیمات
        </CtaButton>
      </div>
    </div>
  );
}

function SettingsDialog() {
  const choice = useConsent((st) => st.choice);
  const choose = useConsent((st) => st.choose);
  const [analytics, setAnalytics] = useState(choice === 'all');
  const ref = useDialogFocus<HTMLDivElement>(closeOverlay);
  const save = () => {
    choose(analytics ? 'all' : 'necessary');
    toast('انتخاب شما ذخیره شد');
    closeOverlay();
  };
  return (
    <>
      <div className={s.scrim} onClick={closeOverlay} onMouseDown={(e) => e.preventDefault()} />
      <div
        ref={ref}
        className={s.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cookie-settings-title"
        tabIndex={-1}
      >
        <h2 id="cookie-settings-title" className={s.dialogTitle}>
          تنظیمات کوکی
        </h2>
        <p className={s.text}>انتخاب کن کدام کوکی‌ها فعال باشند.</p>
        <div className={s.rows}>
          <ToggleRow title="ضروری" sub="سبد خرید، ورود و امنیت. همیشه فعال است." on disabled />
          <ToggleRow
            title="تحلیلی"
            sub="به ما کمک می‌کند بفهمیم کدام بخش‌ها بهتر کار می‌کنند."
            on={analytics}
            onFlip={() => setAnalytics((v) => !v)}
          />
        </div>
        <div className={s.actions}>
          <CtaButton onClick={save}>ذخیره‌ی انتخاب</CtaButton>
          <CtaButton tone="soft" onClick={closeOverlay}>
            بستن
          </CtaButton>
        </div>
      </div>
    </>
  );
}

/** «تنظیمات کوکی» (D-189): essential always on, analytics by choice; opened from the banner or the footer. */
export function CookieSettings() {
  return useSettingsOpen() ? <SettingsDialog /> : null;
}
