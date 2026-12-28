import type { ComponentType } from 'react';
import { MenuScreen, panelScreenFor, type PanelScreen, type PanelScreenProps } from '@/panel/public';

/** The menu as a website page (KAN-163): name search and three columns on a wide desktop. */
function SiteMenuScreen(props: PanelScreenProps) {
  return <MenuScreen {...props} search wide />;
}

const SITE_SCREENS: Partial<Record<PanelScreen, ComponentType<PanelScreenProps>>> = {
  menu: SiteMenuScreen,
};

/** The restaurant app's screen for a panel stack entry, or the site's variant where it has one. */
export const siteScreenFor = (id: PanelScreen): ComponentType<PanelScreenProps> =>
  SITE_SCREENS[id] ?? panelScreenFor(id);
