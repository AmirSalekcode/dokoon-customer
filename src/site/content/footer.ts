import type { Params, Query, RouteName } from '../router/routes';
import { BRAND } from '@/brand';

export interface FooterLink {
  label: string;
  to: RouteName;
  params?: Params;
  query?: Query;
  /** A section of the target page (home #install, #faq), as in the design. */
  section?: string;
}

/** A footer entry that acts on the page instead of navigating (D-189: the cookie settings dialog). */
export interface FooterAction {
  label: string;
  action: 'cookieSettings';
}

/** Second half of the bottom row (prototype-site/SiteFooter.dc.html, KAN-182). */
export const FOOTER_TAGLINE = 'ساخته‌شده برای شهرهای ما';

export const FOOTER_ABOUT = 'سفارش غذا از رستوران‌های شهر شما، با ارسال به در خانه یا مراجعهٔ حضوری.';

/** The design's three columns (prototype-site/Site.dc.html, KAN-182). */
export const FOOTER_COLUMNS: { title: string; links: (FooterLink | FooterAction)[] }[] = [
  {
    title: BRAND.name,
    links: [
      { label: 'درباره‌ی ما', to: 'about' },
      { label: 'ارتباط با ما', to: 'support' },
      { label: 'سفارش‌ها', to: 'orders' },
    ],
  },
  {
    title: 'همکاری',
    links: [
      { label: 'ثبت‌نام رستوران', to: 'apply', query: { kind: 'restaurant' } },
      { label: 'همکاری با پیک', to: 'apply', query: { kind: 'courier' } },
      { label: 'ورود رستوران‌داران', to: 'login', query: { after: '/panel' } },
      { label: 'نصب اپ', to: 'home', section: 'install' },
      { label: 'سؤالات پرتکرار', to: 'home', section: 'faq' },
    ],
  },
  {
    title: 'قوانین',
    links: [
      { label: 'قوانین و مقررات', to: 'terms' },
      { label: 'حریم خصوصی', to: 'privacy' },
      { label: 'قوانین همکاری رستوران‌ها', to: 'partnerTerms' },
      { label: 'سیاست کوکی', to: 'cookies' },
      { label: 'تنظیمات کوکی', action: 'cookieSettings' },
    ],
  },
];
