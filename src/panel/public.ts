/** The panel's public surface for the site's restaurant-owner panel (KAN-126 import boundary). */
export type { paths as PanelPaths } from './api/schema';

export { setPanelApi, type PanelApi } from './api/client';
export { PANEL_TABS, usePanelNav, type PanelScreen } from './nav/nav';
export { panelScreenFor } from './screens/registry';
export type { PanelScreenProps } from './screens/StackScreens';
export { useRestaurant } from './state/restaurant';
