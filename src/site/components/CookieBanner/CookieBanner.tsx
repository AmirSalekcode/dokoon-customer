import { useState } from 'react';
import { readStorage, writeStorage } from '@/lib/storage';
import { safeUrl } from '@/site/lib/safeUrl';
import { CtaButton } from '../CtaButton/CtaButton';
import s from './CookieBanner.module.css';

export const SITE_CONSENT_KEY = 'dk-site-consent';

export interface CookieBannerProps {
  title: string;
  text: string;
  /** Label of the only button. */
  action: string;
  more?: { label: string; href: string };
}

/**
 * Cookie notice (D-160): the site uses essential cookies only, so it informs and has one button.
 * Non-blocking; once closed it stays closed.
 */
export function CookieBanner({ title, text, action, more }: CookieBannerProps) {
  const [seen, setSeen] = useState(() => readStorage(SITE_CONSENT_KEY) === '1');
  if (seen) return null;
  const href = safeUrl(more?.href);
  return (
    <div className={s.banner} role="dialog" aria-modal="false" aria-label={title}>
      <div className={s.body}>
        <b>{title}</b>
        <p className={s.text}>
          {text}{' '}
          {more && href ? (
            <a className={s.more} href={href}>
              {more.label}
            </a>
          ) : null}
        </p>
      </div>
      <CtaButton
        onClick={() => {
          writeStorage(SITE_CONSENT_KEY, '1');
          setSeen(true);
        }}
      >
        {action}
      </CtaButton>
    </div>
  );
}
