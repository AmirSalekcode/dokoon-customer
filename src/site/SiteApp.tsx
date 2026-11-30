import { CursorGlow } from './components/CursorGlow/CursorGlow';
import { IntroSplash } from './components/IntroSplash/IntroSplash';
import { PageContainer } from './components/PageContainer/PageContainer';
import { ScrollProgress } from './components/ScrollProgress/ScrollProgress';
import { Reveal } from './motion/Reveal';
import { useSiteTheme } from './theme/useSiteTheme';

/** Public-site shell (KAN-126). Header, footer and pages arrive in the later site epics. */
export function SiteApp() {
  useSiteTheme();
  return (
    <div data-app="site">
      <ScrollProgress />
      <CursorGlow />
      <main>
        <PageContainer>
          <Reveal index={0} count={1}>
            <h1>دکون</h1>
          </Reveal>
        </PageContainer>
      </main>
      <IntroSplash />
    </div>
  );
}
