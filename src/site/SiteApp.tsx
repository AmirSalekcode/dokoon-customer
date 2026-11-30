import { PageContainer } from './components/PageContainer/PageContainer';
import { useSiteTheme } from './theme/useSiteTheme';

/** Public-site shell (KAN-126). Header, footer and pages arrive in the later site epics. */
export function SiteApp() {
  useSiteTheme();
  return (
    <div data-app="site">
      <main>
        <PageContainer>
          <h1>دکون</h1>
        </PageContainer>
      </main>
    </div>
  );
}
