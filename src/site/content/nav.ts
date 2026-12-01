import type { RouteName } from '../router/routes';

export interface NavItem {
  label: string;
  to: RouteName;
}

/** Main navigation of the header (prototype-site/Site.dc.html). */
export const MAIN_NAV: NavItem[] = [
  { label: 'رستوران‌ها', to: 'restaurants' },
  { label: 'تخفیف‌ها', to: 'offers' },
  { label: 'نصب اپ', to: 'install' },
  { label: 'ارتباط با ما', to: 'support' },
  { label: 'سؤالات پرتکرار', to: 'faq' },
];

/** The signed-in customer's menu. */
export const ACCOUNT_NAV: NavItem[] = [
  { label: 'حساب من', to: 'account' },
  { label: 'سفارش‌ها', to: 'orders' },
  { label: 'آدرس‌های من', to: 'addresses' },
  { label: 'تغییر نقش', to: 'setup' },
];
