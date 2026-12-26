import { BRAND } from '@/brand';

/**
 * DESIGN SAMPLE DATA ONLY (prototype-site/Site.dc.html, HomePage.dc.html, SiteFooter.dc.html).
 * Loaded through loadSiteDemo() (./demo.ts) in dev/mock builds only; never import this file directly.
 * Real contacts, stats and the eNamad seal come from the owner/server later (START_PROMPT_SITE.md §5, §6).
 */
export interface DemoContact {
  title: string;
  sub: string;
  href: string;
}

export interface DemoStat {
  value: number;
  suffix: string;
  label: string;
}

export const siteDemo = {
  /** Test restaurant-owner account of the prototype (the OTP is fixed in the mock only). */
  ownerAccount: { phone: '09130000001', otp: '1234' },
  /** The yellow box on the login screen. */
  demoBox: {
    label: 'ورود نمونه',
    title: 'حساب آزمایشی رستوران‌دار',
    phone: '۰۹۱۳۰۰۰۰۰۰۱',
    otp: '۱۲۳۴',
    note: 'فقط برای بررسی طراحی؛ در نسخه‌ی نهایی حذف می‌شود.',
  },
  /** «ارتباط با ما»: fake numbers and address. */
  contacts: [
    { title: 'تماس تلفنی', sub: '۰۳۱-۰۰۰۰۰۰۰۰ · همه‌ی روزها ۹ صبح تا ۱۱ شب', href: 'tel:+983100000000' },
    { title: 'پشتیبانی در واتس‌اپ', sub: 'پاسخ در کمتر از ۳۰ دقیقه', href: 'https://wa.me/983100000000' },
    { title: `دفتر ${BRAND.name}`, sub: 'شهرضا، خیابان امام (آدرس نمونه)', href: '#/about' },
  ] satisfies DemoContact[],
  /** Home-page stats strip: made-up numbers. */
  homeStats: [
    { value: 3, suffix: '', label: 'شهر فعال' },
    { value: 120, suffix: '+', label: 'رستوران همکار' },
    { value: 30, suffix: '', label: 'دقیقه، میانگین تحویل' },
    { value: 24, suffix: '', label: 'ساعت پشتیبانی هفته' },
  ] satisfies DemoStat[],
  /** Footer placeholder where the real eNamad seal goes. */
  eNamadPlaceholder: 'جای نماد اینماد',
};

export type SiteDemoData = typeof siteDemo;
