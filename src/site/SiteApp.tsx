import { useLayoutEffect } from 'react';
import { CursorGlow } from './components/CursorGlow/CursorGlow';
import { IntroSplash } from './components/IntroSplash/IntroSplash';
import { PageContainer } from './components/PageContainer/PageContainer';
import { ScrollProgress } from './components/ScrollProgress/ScrollProgress';
import { Reveal } from './motion/Reveal';
import { initRouter } from './router/router';
import { RouterView } from './router/RouterView';
import { useSiteTheme } from './theme/useSiteTheme';

/** Public-site shell (KAN-126) with URL routing (KAN-134). Header, footer and pages arrive later. */
export function SiteApp() {
  useSiteTheme();
  useLayoutEffect(() => initRouter(), []);
  return (
    <div data-app="site">
      <ScrollProgress />
      <CursorGlow />
      <main>
        <PageContainer>
          <Reveal index={0} count={1}>
            <RouterView />
          </Reveal>
        </PageContainer>
      </main>
      <IntroSplash />
    </div>
  );
}
