import type { ComponentType } from 'react';
import { LoadingState } from '@/components/library/LoadingState';
import { splitComponent } from '../lazy';
import { preloadHosts } from '../shell/hosts';
import type { PanelScreen } from '../nav/nav';
import { LoginScreen } from './auth/LoginScreen';
import { ShiftScreen } from './auth/ShiftScreen';
import { PanelErrorScreen, type PanelScreenProps } from './StackScreens';

/** Fallback while a screen chunk loads: the design system's list skeleton, same as the boot screen. */
const SCREEN_FALLBACK = <LoadingState variant="list" rows={3} />;

const split = (load: () => Promise<{ default: ComponentType<PanelScreenProps> }>) =>
  splitComponent(load, SCREEN_FALLBACK);
const regDocsScreen = split(() => import('./reg/RegDocsScreen').then((m) => ({ default: m.RegDocsScreen })));
const regScreen = split(() => import('./reg/RegScreen').then((m) => ({ default: m.RegScreen })));
const regStatusScreen = split(() =>
  import('./auth/RegStatusScreen').then((m) => ({ default: m.RegStatusScreen })),
);
const soundScreen = split(() => import('./SoundScreen').then((m) => ({ default: m.SoundScreen })));
const infoScreen = split(() => import('./account/InfoScreen').then((m) => ({ default: m.InfoScreen })));
const notifsScreen = split(() => import('./account/NotifsScreen').then((m) => ({ default: m.NotifsScreen })));
const shebaScreen = split(() => import('./account/ShebaScreen').then((m) => ({ default: m.ShebaScreen })));
const helpScreen = split(() => import('./account/SupportScreens').then((m) => ({ default: m.HelpScreen })));
const newTicketScreen = split(() =>
  import('./account/SupportScreens').then((m) => ({ default: m.NewTicketScreen })),
);
const ticketScreen = split(() =>
  import('./account/SupportScreens').then((m) => ({ default: m.TicketScreen })),
);
const orderScreen = split(() => import('./orders/OrderScreen').then((m) => ({ default: m.OrderScreen })));
const ordersScreen = split(() => import('./orders/OrdersScreen').then((m) => ({ default: m.OrdersScreen })));
const catsScreen = split(() => import('./menu/CatsScreen').then((m) => ({ default: m.CatsScreen })));
const dishScreen = split(() => import('./menu/DishScreen').then((m) => ({ default: m.DishScreen })));
const groupScreen = split(() => import('./menu/GroupScreen').then((m) => ({ default: m.GroupScreen })));
const menuScreen = split(() => import('./menu/MenuScreen').then((m) => ({ default: m.MenuScreen })));
const reportsScreen = split(() =>
  import('./reports/ReportsScreen').then((m) => ({ default: m.ReportsScreen })),
);
const settleScreen = split(() => import('./reports/SettleScreen').then((m) => ({ default: m.SettleScreen })));
const accountScreen = split(() =>
  import('./account/AccountScreen').then((m) => ({ default: m.AccountScreen })),
);
const deliveryScreen = split(() =>
  import('./account/DeliveryScreen').then((m) => ({ default: m.DeliveryScreen })),
);
const termsScreen = split(() => import('./terms/TermsScreen').then((m) => ({ default: m.TermsScreen })));
const hoursScreen = split(() => import('./account/HoursScreen').then((m) => ({ default: m.HoursScreen })));

const SCREENS: Record<PanelScreen, ComponentType<PanelScreenProps>> = {
  orders: ordersScreen.Component,
  order: orderScreen.Component,
  menu: menuScreen.Component,
  cats: catsScreen.Component,
  dish: dishScreen.Component,
  group: groupScreen.Component,
  reports: reportsScreen.Component,
  settle: settleScreen.Component,
  account: accountScreen.Component,
  hours: hoursScreen.Component,
  delivery: deliveryScreen.Component,
  info: infoScreen.Component,
  sheba: shebaScreen.Component,
  notifs: notifsScreen.Component,
  help: helpScreen.Component,
  terms: termsScreen.Component,
  newticket: newTicketScreen.Component,
  ticket: ticketScreen.Component,
  login: LoginScreen,
  reg: regScreen.Component,
  'reg-status': regStatusScreen.Component,
  'reg-docs': regDocsScreen.Component,
  shift: ShiftScreen,
  sound: soundScreen.Component,
  error: PanelErrorScreen,
};

export const panelScreenFor = (id: PanelScreen) => SCREENS[id];

/** Screens that show the business header + navigation (the four root tabs). */
export const SHELL_SCREENS: readonly PanelScreen[] = ['orders', 'menu', 'reports', 'account'];

/**
 * Warm the post-login chunks (orders + shift + the four root tabs) right after sign-in succeeds, so the
 * first screen after the code is verified opens without a loading flash.
 */
export function preloadPostLoginScreens() {
  preloadHosts();
  for (const s of [ordersScreen, orderScreen, menuScreen, reportsScreen, accountScreen]) s.preload();
}
