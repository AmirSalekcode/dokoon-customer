/** The panel's public surface for the site's restaurant-owner panel (KAN-126 import boundary). */
export type { paths as PanelPaths } from './api/schema';

export { setPanelApi, type PanelApi } from './api/client';
export { PANEL_TABS, usePanelNav, type PanelScreen } from './nav/nav';
export { panelScreenFor } from './screens/registry';
export type { PanelScreenProps } from './screens/StackScreens';
export { MenuScreen } from './screens/menu/MenuScreen';
export { HoursScreen } from './screens/account/HoursScreen';
export { AccountScreen } from './screens/account/AccountScreen';
export { useRestaurant } from './state/restaurant';
export type { LiveStatus } from './realtime/client';
export { reconnectLive, useLive } from './realtime/live';
export { PanelOverlayHost } from './shell/PanelOverlayHost';
export { toggleOpen } from './shell/openSwitch';
export { useShiftLive } from './shell/useShiftLive';
export { useShift } from './state/shift';
export { PERIODS, useReports, type Period } from './state/reports';
export { setReportDisplay } from './reports/display';
export { PrintHost, Receipt } from './orders/print';
export type { Order, Report } from './api/types';
