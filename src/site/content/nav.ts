import type { RouteName } from '../router/routes';

export interface NavItem {
  label: string;
  to: RouteName;
  /** A section of the home page (design anchors `#install`, `#faq`). */
  section?: string;
}

/** Main navigation of the header (prototype-site/Site.dc.html). */
export const MAIN_NAV: NavItem[] = [
  { label: 'رستوران‌ها', to: 'restaurants' },
  { label: 'تخفیف‌ها', to: 'offers' },
  { label: 'نصب اپ', to: 'home', section: 'install' },
  { label: 'ارتباط با ما', to: 'support' },
  { label: 'سؤالات پرتکرار', to: 'home', section: 'faq' },
];
