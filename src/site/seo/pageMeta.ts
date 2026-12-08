import { siteEnv } from '@/config/env';
import { ROUTES, type RouteName } from '../router/routes';

/** The production origin (D-153); a build may set another with `VITE_SITE_ORIGIN` (KAN-243). */
export const DEFAULT_ORIGIN = 'https://dokoonapp.ir';
/** `VITE_SITE_ORIGIN` when it is a safe http(s) origin, else the production one; never a trailing slash. */
export function readOrigin(raw: unknown): string {
  const text = String(raw ?? '').trim();
  if (!/^https?:\/\/[^/\s?#]+/i.test(text)) return DEFAULT_ORIGIN;
  try {
    return new URL(text).origin;
  } catch {
    return DEFAULT_ORIGIN;
  }
}
export const SITE_ORIGIN = readOrigin(siteEnv.VITE_SITE_ORIGIN);
/** A demo or preview build (`VITE_SITE_NOINDEX=true`, set by the mock build): no page is indexed. */
export const SITE_NOINDEX = String(siteEnv.VITE_SITE_NOINDEX ?? '').trim() === 'true';
export const BRAND = 'دکون';
const PANEL = 'پنل رستوران';

/**
 * Title, description and indexing of every site page (KAN-179). Only public content pages are indexed; the
 * panel, account, cart, sign-in, payment and search pages are `noindex`. `public-site/sitemap.xml` lists the
 * indexed pages without parameters (a test keeps the two in step).
 */
export interface PageMeta {
  title: string;
  description?: string;
  index: boolean;
}

const page = (title: string, description: string): PageMeta => ({ title, description, index: true });
const hidden = (title: string): PageMeta => ({ title, index: false });
const panel = (title: string): PageMeta => ({ title: `${title} | ${PANEL}`, index: false });

export const PAGE_META: Record<RouteName, PageMeta> = {
  home: page(
    'سفارش آنلاین غذا',
    'سفارش آنلاین غذا از رستوران‌های شهر شما با دکون؛ زمان رسیدن را خود رستوران اعلام می‌کند.',
  ),
  restaurants: page('رستوران‌ها', 'فهرست رستوران‌های دکون با دسته‌بندی، مرتب‌سازی و رستوران‌های باز.'),
  search: hidden('جست‌وجو'),
  restaurant: page('منوی رستوران', 'منو، قیمت‌ها و زمان رسیدن سفارش این رستوران در دکون.'),
  restinfo: page('اطلاعات رستوران', 'نشانی، ساعت کاری و راه تماس با رستوران در دکون.'),
  offers: page('تخفیف‌ها و پیشنهادها', 'تخفیف‌ها و پیشنهادهای امروز رستوران‌ها در دکون.'),
  campaign: page('پیشنهاد ویژه', 'رستوران‌های این پیشنهاد ویژه‌ی دکون.'),
  cart: hidden('سبد خرید'),
  checkout: hidden('تکمیل سفارش'),
  gateway: hidden('پرداخت'),
  payreturn: hidden('پرداخت'),
  orders: hidden('سفارش‌ها'),
  track: hidden('پیگیری سفارش'),
  paid: hidden('سفارش ثبت شد'),
  payfail: hidden('پرداخت ناموفق'),
  cancel: hidden('لغو سفارش'),
  report: hidden('گزارش مشکل'),
  rateorder: hidden('امتیاز به سفارش'),
  addresses: hidden('آدرس‌ها'),
  addaddr: hidden('آدرس جدید'),
  promos: hidden('کدهای تخفیف'),
  notifs: hidden('اعلان‌ها'),
  account: hidden('حساب کاربری'),
  editprof: hidden('ویرایش حساب'),
  settings: hidden('تنظیمات'),
  favs: hidden('رستوران‌های محبوب'),
  invite: hidden('دعوت از دوستان'),
  rateapp: hidden('امتیاز به اپ'),
  login: hidden('ورود'),
  otp: hidden('کد تأیید'),
  setup: hidden('انتخاب نقش'),
  rolemis: hidden('نقش حساب'),
  noowner: hidden('رستورانی ثبت نشده'),
  apply: page('همکاری با دکون', 'ثبت درخواست همکاری رستوران‌ها و پیک‌ها با دکون.'),
  support: page('ارتباط با ما', 'راه‌های تماس با پشتیبانی دکون، پرسش‌های متداول و ارسال پیام.'),
  about: page('درباره‌ی ما', 'دکون چیست و چطور غذای محله را تازه و گرم به دست شما می‌رساند.'),
  terms: page('قوانین و مقررات', 'قوانین و مقررات استفاده از دکون.'),
  privacy: page('حریم خصوصی', 'سیاست حریم خصوصی دکون.'),
  cookies: page('سیاست کوکی', 'کوکی‌های ضروری و تحلیلی سایت دکون و تغییر انتخاب شما.'),
  social: page('شبکه‌های اجتماعی', 'دکون در شبکه‌های اجتماعی.'),
  install: page('نصب اپ دکون', 'نصب اپ دکون روی اندروید و آیفون.'),
  faq: page('پرسش‌های متداول', 'پاسخ پرسش‌های متداول درباره‌ی سفارش، پرداخت و ارسال در دکون.'),
  panel: panel('سفارش‌ها'),
  panelShift: panel('شروع شیفت'),
  panelOrder: panel('جزئیات سفارش'),
  panelMenu: panel('منو'),
  panelFood: panel('غذای منو'),
  panelHours: panel('ساعت کاری'),
  panelSettings: panel('تنظیمات'),
  panelAccount: panel('حساب و تنظیمات'),
  panelReports: panel('گزارش‌ها'),
  panelSettlements: panel('تسویه‌ها'),
  panelSettlement: panel('جزئیات تسویه'),
};

/** Indexed pages without parameters, in the order of the route table: the sitemap. */
export const sitemapPaths = (): string[] =>
  (Object.keys(ROUTES) as RouteName[])
    .filter((n) => PAGE_META[n].index && !ROUTES[n].path.includes(':'))
    .map((n) => ROUTES[n].path);
