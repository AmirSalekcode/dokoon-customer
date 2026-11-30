import { useEffect } from 'react';
import type { ErrorKind } from '@/api/errors';
import { ErrorPage } from '@/components/library/ErrorPage';
import { ERROR_CONTENT, type ErrorAction } from '@/errors/errorContent';
import { go } from '../router/router';
import s from './SiteErrorPage.module.css';

export interface SiteErrorPageProps {
  kind: ErrorKind;
  /** Repeat what failed; without it «تلاش دوباره» reloads the page. */
  onRetry?: () => void;
}

/**
 * The shared full-page error (same texts as the apps, D: one mapping in src/errors) with the website's
 * actions. Server messages never reach it: only the kind does.
 */
export function SiteErrorPage({ kind, onRetry }: SiteErrorPageProps) {
  const c = ERROR_CONTENT[kind];

  // Offline repeats the request by itself when the connection returns.
  useEffect(() => {
    if (kind !== 'offline' || !onRetry) return;
    window.addEventListener('online', onRetry);
    return () => window.removeEventListener('online', onRetry);
  }, [kind, onRetry]);

  const act = (action?: ErrorAction) => {
    switch (action) {
      case 'home':
        return go('home');
      case 'login':
        return go('login', {}, { after: window.location.pathname + window.location.search });
      case 'support':
        return go('support');
      case 'orders':
        return go('orders');
      default:
        if (onRetry) onRetry();
        else window.location.reload();
    }
  };

  return (
    <div className={s.page}>
      <ErrorPage
        code={c.code}
        title={c.title}
        text={c.text}
        d={c.d}
        cta={c.cta}
        ctaSecondary={c.sec}
        onPrimary={() => act(c.act)}
        onSecondary={() => act(c.secAct)}
      />
    </div>
  );
}
