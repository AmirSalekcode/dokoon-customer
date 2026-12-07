import { buildPath, type Params, type Query, type RouteName } from '../router/routes';
import type { PanelScreen } from '@/panel/public';

/** The panel's own stack screen for a site URL, and back (KAN-159). Pure, so the table can be tested. */
export interface PanelTarget {
  screen: PanelScreen;
  params: Record<string, string>;
}

/** Top-level sections of the header menu. */
export type PanelSection = 'orders' | 'menu' | 'reports' | 'account';

export const PANEL_ROUTE_NAMES = [
  'panel',
  'panelShift',
  'panelOrder',
  'panelMenu',
  'panelFood',
  'panelHours',
  'panelSettings',
  'panelAccount',
  'panelReports',
  'panelSettlements',
  'panelSettlement',
] as const satisfies readonly RouteName[];
export type PanelRouteName = (typeof PANEL_ROUTE_NAMES)[number];

export const isPanelRoute = (name: string): name is PanelRouteName =>
  (PANEL_ROUTE_NAMES as readonly string[]).includes(name);

const PANEL_TITLES: Record<Exclude<PanelRouteName, 'panelFood'>, string> = {
  panel: 'سفارش‌ها',
  panelShift: 'شروع شیفت',
  panelOrder: 'جزئیات سفارش',
  panelMenu: 'منو',
  panelHours: 'ساعت کاری',
  panelSettings: 'تنظیمات',
  panelAccount: 'حساب و تنظیمات',
  panelReports: 'گزارش‌ها',
  panelSettlements: 'تسویه‌ها',
  panelSettlement: 'جزئیات تسویه',
};

/** The page heading of a panel URL (KAN-178): the panel screens have bars, the website page needs an h1. */
export function panelTitle(name: PanelRouteName, params: Params = {}): string {
  if (name === 'panelFood') return params.foodId === NEW_FOOD ? 'غذای جدید' : 'ویرایش غذا';
  return PANEL_TITLES[name];
}

/**
 * The four main sections get a visible title with a short line under it (design v2, KAN-196); sub-pages
 * have their own bar with a back button, so their h1 stays for screen readers only.
 */
const PANEL_LEADS: Partial<Record<PanelRouteName, string>> = {
  panel: 'سفارش‌های تازه را بپذیرید، زمان آماده‌سازی را اعلام کنید و به پیک تحویل دهید.',
  panelMenu: 'غذاها، قیمت‌ها، موجودی و عکس‌های منوی رستوران.',
  panelReports: 'فروش، پرفروش‌ها و تسویه‌های رستوران.',
  panelAccount: 'اطلاعات رستوران، ساعت کاری، حساب بانکی و پشتیبانی.',
};
export const panelLead = (name: PanelRouteName): string | undefined => PANEL_LEADS[name];

/** The «new food» pseudo id of `/panel/menu/:foodId`; the category goes in `?cat=`. */
export const NEW_FOOD = 'new';

export function targetForRoute(name: PanelRouteName, params: Params, query: Query = {}): PanelTarget {
  switch (name) {
    case 'panelShift':
      return { screen: 'shift', params: {} };
    case 'panelOrder':
      return { screen: 'order', params: { id: params.id } };
    case 'panelMenu':
      return { screen: 'menu', params: {} };
    case 'panelFood':
      return params.foodId === NEW_FOOD
        ? { screen: 'dish', params: query.cat ? { cat: query.cat } : {} }
        : { screen: 'dish', params: { id: params.foodId } };
    case 'panelHours':
      return { screen: 'hours', params: {} };
    case 'panelSettings':
      return { screen: 'info', params: {} };
    case 'panelAccount':
      return { screen: 'account', params: {} };
    case 'panelReports':
    case 'panelSettlements':
      return { screen: 'reports', params: {} };
    case 'panelSettlement':
      return { screen: 'settle', params: { id: params.id } };
    default:
      return { screen: 'orders', params: {} };
  }
}

/** The page a sub-page sits on (roadmap §3 back rule): a direct URL puts it under the sub-page. */
const PARENT: Partial<Record<PanelScreen, PanelScreen>> = {
  dish: 'menu',
  order: 'orders',
  hours: 'account',
  info: 'account',
  settle: 'reports',
};

/**
 * The panel stack for a URL entered directly: the screen, with its logical parent under it, so the
 * screen's own back and its «save → back» return to the parent page instead of doing nothing (KAN-164).
 */
export function stackForRoute(name: PanelRouteName, params: Params, query: Query = {}): PanelTarget[] {
  const target = targetForRoute(name, params, query);
  const parent = PARENT[target.screen];
  return parent ? [{ screen: parent, params: {} }, target] : [target];
}

/** URL of a panel screen; null for sub-screens that live inside their parent's URL (they stay on it). */
export function urlForScreen(screen: PanelScreen, params: Record<string, string> = {}): string | null {
  switch (screen) {
    case 'orders':
      return buildPath('panel');
    case 'shift':
      return buildPath('panelShift');
    case 'order':
      return params.id ? buildPath('panelOrder', { id: params.id }) : null;
    case 'menu':
      return buildPath('panelMenu');
    case 'dish':
      return params.id
        ? buildPath('panelFood', { foodId: params.id })
        : buildPath('panelFood', { foodId: NEW_FOOD }, { cat: params.cat });
    case 'hours':
      return buildPath('panelHours');
    case 'info':
      return buildPath('panelSettings');
    case 'account':
      return buildPath('panelAccount');
    case 'reports':
      return buildPath('panelReports');
    case 'settle':
      return params.id ? buildPath('panelSettlement', { id: params.id }) : null;
    default:
      return null;
  }
}

/** Which header item is lit for a route. */
export function sectionOf(name: PanelRouteName): PanelSection {
  switch (name) {
    case 'panelMenu':
    case 'panelFood':
      return 'menu';
    case 'panelReports':
    case 'panelSettlements':
    case 'panelSettlement':
      return 'reports';
    case 'panelHours':
    case 'panelSettings':
    case 'panelAccount':
      return 'account';
    default:
      return 'orders';
  }
}

export const PANEL_MENU: readonly { section: PanelSection; label: string; to: PanelRouteName }[] = [
  { section: 'orders', label: 'سفارش‌ها', to: 'panel' },
  { section: 'menu', label: 'منو', to: 'panelMenu' },
  { section: 'reports', label: 'گزارش‌ها', to: 'panelReports' },
  { section: 'account', label: 'حساب و تنظیمات', to: 'panelAccount' },
];
