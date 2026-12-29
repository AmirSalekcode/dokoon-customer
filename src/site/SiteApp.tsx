import { useLayoutEffect, type MouseEvent, type ReactNode } from 'react';
import { ToastHost } from '@/components/base/Toast';
import { ArtSprite } from '@/components/primitives/ArtSprite';
import { bindSession } from './auth/session';
import { CookieBanner, CookieSettings } from './components/CookieBanner/CookieBanner';
import { CursorGlow } from './components/CursorGlow/CursorGlow';
import { IntroSplash } from './components/IntroSplash/IntroSplash';
import { OfflineBanner } from './components/OfflineBanner/OfflineBanner';
import { ScrollProgress } from './components/ScrollProgress/ScrollProgress';
import { SiteFooter } from './components/SiteFooter/SiteFooter';
import { SiteHeader } from './components/SiteHeader/SiteHeader';
import { SiteErrorBoundary } from './errors/SiteErrorBoundary';
import { useEntryCascade } from './motion/useEntryCascade';
import { followInternalLink } from './router/links';
import { initRouter, useRouter } from './router/router';
import { scrollToInitialHash } from './router/section';
import { RouterView } from './router/RouterView';
import { usePageMeta } from './seo/usePageMeta';
import { useSiteTheme } from './theme/useSiteTheme';
import { BRAND } from '@/brand';

/** A plain hash link would be read by the router as a history step, so focus is moved instead. */
function skipToContent(e: MouseEvent) {
  e.preventDefault();
  document.getElementById('site-main')?.focus();
}

/** Public-site shell (KAN-126) with URL routing (KAN-134) header (KAN-138) and footer (KAN-139). */
export function SiteApp({ extra }: { extra?: ReactNode }) {
  useSiteTheme();
  usePageMeta();
  useLayoutEffect(() => {
    // The guard must be in place before the router reads the first URL.
    const unbind = bindSession();
    const stop = initRouter();
    scrollToInitialHash();
    return () => {
      stop();
      unbind();
    };
  }, []);
  // The restaurant panel brings its own shell (KAN-119).
  const panel = useRouter((st) => !!st.match?.name.startsWith('panel'));
  // The page fills from the top down on entry and on every page change (KAN-239).
  const page = useRouter((st) => st.match?.name);
  useEntryCascade(page);
  return (
    <div data-app="site" onClick={followInternalLink}>
      <ArtSprite />
      <a className="skip-link" href="#site-main" onClick={skipToContent}>
        پرش به محتوا
      </a>
      <ScrollProgress />
      <CursorGlow />
      {panel ? <OfflineBanner /> : <SiteHeader />}
      <main id="site-main" tabIndex={-1}>
        <SiteErrorBoundary page={page}>
          <RouterView />
        </SiteErrorBoundary>
      </main>
      {panel ? null : <SiteFooter />}
      {panel ? null : (
        <CookieBanner
          title="درباره‌ی کوکی‌ها"
          text={`${BRAND.name} برای کار کردن سبد خرید و ورود شما از کوکی‌های ضروری استفاده می‌کند. کوکی‌های تحلیلی فقط با اجازه‌ی شما فعال می‌شوند.`}
          more={{ label: 'توضیح بیشتر', href: '/cookies' }}
        />
      )}
      {panel ? null : <CookieSettings />}
      <ToastHost placement="page" />
      {extra}
      <IntroSplash />
    </div>
  );
}
