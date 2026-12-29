import type { Role, RouteName } from '../router/router';

/** Line icons of the admin menu (prototype `IC`), 24×24 stroke paths. */
export const NAV_ICONS = {
  dash: 'M4 13h6V4H4zM14 20h6V11h-6zM14 8h6V4h-6zM4 20h6v-3H4z',
  orders: 'M7 3h10a1 1 0 0 1 1 1v17l-3-2-3 2-3-2-3 2V4a1 1 0 0 1 1-1zM9 8h6M9 12h6',
  pay: 'M3 7h18v12H3zM3 11h18M7 15h3',
  rest: 'M5 4v7a3 3 0 0 0 3 3v6M8 4v6M11 4v7a3 3 0 0 1-3 3M17 4c-2 1-3 4-3 7h3v9',
  cour: 'M5 17a2.5 2.5 0 1 0 .01 0M19 17a2.5 2.5 0 1 0 .01 0M5 17l4-8h5l3 8M9 9L8 6H6',
  cust: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c1-4 4-6 8-6s7 2 8 6',
  fin: 'M12 3v18M16 7c-1-1.5-2.5-2-4-2-2 0-4 1-4 3s2 3 4 3 4 1 4 3-2 3-4 3c-1.5 0-3-.5-4-2',
  ads: 'M4 10v4h3l6 4V6L7 10zM17 9a4 4 0 0 1 0 6',
  sup: 'M4 5h16v11H9l-5 4z',
  city: 'M12 21s-6-5.5-6-10a6 6 0 1 1 12 0c0 4.5-6 10-6 10zM12 8.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  set: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 5v4M8 15v4',
  log: 'M6 3h9l3 3v15H6zM9 11h6M9 15h6',
  money: 'M3 7h18v12H3zM12 10v6M9.5 12h5',
} as const;

export interface NavItem {
  key: string;
  label: string;
  icon: keyof typeof NAV_ICONS;
  /** Only the super admin sees it (the route itself also lists `roles: ['super']`). */
  superOnly?: boolean;
  /** Set once the screen exists; an item without a route is not shown yet. */
  route?: RouteName;
  /** Detail routes that live under this item (the header and the active mark stay on it). */
  also?: readonly RouteName[];
}
export interface NavGroup {
  title: string;
  items: readonly NavItem[];
}

/**
 * The one menu config (prototype `MENU`, KAN-211). Labels, groups, icons and role are fixed here; each later
 * task only adds `route` to its item (and the route to `ROUTES`). On a merge conflict keep both sides.
 */
export const NAV: readonly NavGroup[] = [
  { title: 'نمای کلی', items: [{ key: 'dash', label: 'داشبورد', icon: 'dash', route: 'home' }] },
  {
    title: 'عملیات',
    items: [
      { key: 'live', label: 'سفارش‌های زنده', icon: 'orders', route: 'live' },
      { key: 'orders', label: 'همه‌ی سفارش‌ها', icon: 'orders', route: 'orders', also: ['order'] },
      {
        key: 'pays',
        label: 'پرداخت‌ها',
        icon: 'pay',
        route: 'payments',
        also: ['payment', 'paymentMismatches', 'refunds', 'paymentRules'],
      },
    ],
  },
  {
    title: 'همکاران',
    items: [
      { key: 'rests', label: 'رستوران‌ها', icon: 'rest', route: 'restaurants', also: ['restaurant'] },
      {
        key: 'rreq',
        label: 'درخواست رستوران‌ها',
        icon: 'rest',
        route: 'restaurantRequests',
        also: ['request'],
      },
      { key: 'couriers', label: 'پیک‌ها', icon: 'cour', route: 'couriers', also: ['courier'] },
      { key: 'fleets', label: 'ناوگان‌ها', icon: 'cour', route: 'fleets' },
      { key: 'creq', label: 'درخواست پیک‌ها', icon: 'cour', route: 'courierRequests' },
      { key: 'custs', label: 'مشتری‌ها', icon: 'cust', route: 'customers', also: ['customer'] },
      { key: 'shebaq', label: 'تغییر شماره‌ی شبا', icon: 'fin', superOnly: true, route: 'shebaRequests' },
      { key: 'photos', label: 'عکس غذاها', icon: 'rest', route: 'dishPhotos' },
    ],
  },
  {
    title: 'مالی',
    items: [
      {
        key: 'setlr',
        label: 'تسویه‌ی رستوران‌ها',
        icon: 'fin',
        route: 'settlements',
        also: ['restaurantDebts'],
      },
      { key: 'setlc', label: 'تسویه‌ی پیک‌ها', icon: 'fin', route: 'settlementsCourier' },
      { key: 'fees', label: 'کمیسیون و هزینه‌ی ارسال', icon: 'money', superOnly: true, route: 'finance' },
      { key: 'gateways', label: 'درگاه‌های پرداخت', icon: 'pay', superOnly: true, route: 'gateways' },
      { key: 'providers', label: 'ارائه‌دهندگان ارسال', icon: 'cour', superOnly: true },
    ],
  },
  {
    title: 'بازاریابی',
    items: [
      { key: 'banners', label: 'بنرها', icon: 'ads', route: 'banners' },
      { key: 'codes', label: 'کدهای تخفیف', icon: 'ads', route: 'discountCodes' },
    ],
  },
  {
    title: 'پشتیبانی',
    items: [
      { key: 'tickets', label: 'تیکت‌ها و شکایت‌ها', icon: 'sup', route: 'tickets', also: ['ticket'] },
      { key: 'supportSettings', label: 'تنظیمات پشتیبانی', icon: 'set', route: 'supportSettings' },
      { key: 'reviews', label: 'نظر مشتری‌ها', icon: 'sup', route: 'reviews' },
    ],
  },
  {
    title: 'مدیریت',
    items: [
      { key: 'cities', label: 'شهرها و محدوده‌ها', icon: 'city', superOnly: true, route: 'cities' },
      { key: 'admins', label: 'ادمین‌ها و دسترسی‌ها', icon: 'cust', superOnly: true, route: 'admins' },
      { key: 'settings', label: 'تنظیمات عمومی', icon: 'set', superOnly: true, route: 'settings' },
      { key: 'content', label: 'متن‌ها و قوانین', icon: 'log', superOnly: true, route: 'content' },
      { key: 'log', label: 'گزارش فعالیت', icon: 'log', superOnly: true, route: 'log' },
    ],
  },
];

export type ShownNavItem = NavItem & { route: RouteName };
export interface ShownNavGroup {
  title: string;
  items: ShownNavItem[];
}

/** The menu one role sees: built screens only, super-only items hidden from a city admin, empty groups dropped. */
export function navFor(role: Role, nav: readonly NavGroup[] = NAV): ShownNavGroup[] {
  return nav
    .map((g) => ({
      title: g.title,
      items: g.items.filter((i): i is ShownNavItem => !!i.route && (!i.superOnly || role === 'super')),
    }))
    .filter((g) => g.items.length > 0);
}

/** Header crumb of a route: its menu group and label; null for routes outside the menu. */
export function navTitle(
  route: RouteName,
  nav: readonly NavGroup[] = NAV,
): { group: string; label: string } | null {
  for (const g of nav) {
    const item = g.items.find((i) => i.route === route || i.also?.includes(route));
    if (item) return { group: g.title, label: item.label };
  }
  return null;
}
