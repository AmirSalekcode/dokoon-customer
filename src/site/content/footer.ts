import type { Params, Query, RouteName } from '../router/routes';

export interface FooterLink {
  label: string;
  to: RouteName;
  params?: Params;
  query?: Query;
}

export const FOOTER_ABOUT = 'سفارش غذا از رستوران‌های شهر شما، با پیک موتوری دکون.';

export const FOOTER_COLUMNS: { title: string; links: FooterLink[] }[] = [
  {
    title: 'دکون',
    links: [
      { label: 'درباره‌ی ما', to: 'about' },
      { label: 'ارتباط با ما', to: 'support' },
      { label: 'شبکه‌های اجتماعی', to: 'social' },
      { label: 'سفارش‌ها', to: 'orders' },
    ],
  },
  {
    title: 'همکاری',
    links: [
      { label: 'ثبت‌نام رستوران', to: 'apply', query: { kind: 'restaurant' } },
      { label: 'همکاری با پیک', to: 'apply', query: { kind: 'courier' } },
      { label: 'ورود رستوران‌داران', to: 'login', query: { after: '/panel' } },
      { label: 'نصب اپ', to: 'install' },
      { label: 'سؤالات پرتکرار', to: 'faq' },
    ],
  },
  {
    title: 'قوانین',
    links: [
      { label: 'قوانین و مقررات', to: 'terms' },
      { label: 'حریم خصوصی', to: 'privacy' },
    ],
  },
];
