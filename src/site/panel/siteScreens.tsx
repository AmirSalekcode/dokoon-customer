import type { ComponentType } from 'react';
import {
  AccountScreen,
  HoursScreen,
  MenuScreen,
  panelScreenFor,
  type PanelScreen,
  type PanelScreenProps,
} from '@/panel/public';
import { isDemo } from '../config/demo';

/** The menu as a website page (KAN-163): name search and three columns on a wide desktop. */
function SiteMenuScreen(props: PanelScreenProps) {
  return <MenuScreen {...props} search wide />;
}

/**
 * Weekly hours (KAN-165): several ranges a day only in dev/mock builds, because the contract has one range
 * per day (contract note 49); production keeps one range, like the restaurant app.
 */
function SiteHoursScreen(props: PanelScreenProps) {
  return <HoursScreen {...props} multiRange={isDemo()} />;
}

/** Account (KAN-166): no dark-mode switch, because the site is light only. */
function SiteAccountScreen(props: PanelScreenProps) {
  return <AccountScreen {...props} themeSwitch={false} />;
}

const SITE_SCREENS: Partial<Record<PanelScreen, ComponentType<PanelScreenProps>>> = {
  menu: SiteMenuScreen,
  hours: SiteHoursScreen,
  account: SiteAccountScreen,
};

/** The restaurant app's screen for a panel stack entry, or the site's variant where it has one. */
export const siteScreenFor = (id: PanelScreen): ComponentType<PanelScreenProps> =>
  SITE_SCREENS[id] ?? panelScreenFor(id);
