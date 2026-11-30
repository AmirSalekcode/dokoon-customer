import { useLayoutEffect, type ReactNode } from 'react';
import { bindSession } from './auth/session';
import { CursorGlow } from './components/CursorGlow/CursorGlow';
import { IntroSplash } from './components/IntroSplash/IntroSplash';
import { OfflineBanner } from './components/OfflineBanner/OfflineBanner';
import { PageContainer } from './components/PageContainer/PageContainer';
import { ScrollProgress } from './components/ScrollProgress/ScrollProgress';
import { SiteErrorBoundary } from './errors/SiteErrorBoundary';
import { Reveal } from './motion/Reveal';
import { initRouter } from './router/router';
import { RouterView } from './router/RouterView';
import { useSiteTheme } from './theme/useSiteTheme';

/** Public-site shell (KAN-126) with URL routing (KAN-134). Header, footer and pages arrive later. */
export function SiteApp({ extra }: { extra?: ReactNode }) {
  useSiteTheme();
  useLayoutEffect(() => {
    // The guard must be in place before the router reads the first URL.
    const unbind = bindSession();
    const stop = initRouter();
    return () => {
      stop();
      unbind();
    };
  }, []);
  return (
    <div data-app="site">
      <ScrollProgress />
      <CursorGlow />
      <OfflineBanner />
      <main>
        <PageContainer>
          <Reveal index={0} count={1}>
            <SiteErrorBoundary>
              <RouterView />
            </SiteErrorBoundary>
          </Reveal>
        </PageContainer>
      </main>
      {extra}
      <IntroSplash />
    </div>
  );
}
