import { InstallGuide } from '../../components/InstallGuide/InstallGuide';
import { installGuides } from '../../components/InstallGuide/installGuides';
import { siteConfig } from '../../config/site';
import { HOME } from '../../content/home';
import { StaticPage } from './StaticPage';

/** Install instructions; links and the APK checksum come from `VITE_SITE_*`. */
export default function InstallPage() {
  return (
    <StaticPage title={HOME.install.title}>
      <InstallGuide guides={installGuides(siteConfig)} label={HOME.install.tabs} anchor="install" />
    </StaticPage>
  );
}
