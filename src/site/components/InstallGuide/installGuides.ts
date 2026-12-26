import type { SiteConfig } from '@/site/config/site';
import type { Guide } from './InstallGuide';
import { BRAND } from '@/brand';

/**
 * The site's install instructions. Android comes first (KAN-198) and lists every Android way: Bazaar,
 * Myket and the direct APK; a way whose link is not configured yet is shown as «به‌زودی», never as a link.
 */
export function installGuides(config: SiteConfig): Guide[] {
  return [
    {
      id: 'android',
      label: 'اندروید',
      ways: [
        { label: 'دریافت از بازار', sub: 'به‌روزرسانی خودکار', href: config.bazaarUrl },
        { label: 'دریافت از مایکت', sub: 'به‌روزرسانی خودکار', href: config.myketUrl },
        { label: 'دانلود مستقیم (APK)', sub: 'بدون نیاز به فروشگاه', href: config.apkUrl },
      ],
      steps: [
        { title: 'یکی از راه‌های بالا را انتخاب کنید', text: 'بازار، مایکت یا دانلود مستقیم فایل APK.' },
        {
          title: 'برنامه را نصب کنید',
          text: 'برای فایل APK، اندروید یک بار اجازه‌ی نصب از مرورگر را می‌خواهد.',
        },
        { title: 'با شماره‌ی موبایل وارد شوید', text: 'سبد، آدرس‌ها و سفارش‌هایتان همراه شماست.' },
      ],
      note:
        config.apkUrl && config.apkSha256
          ? 'پیش از نصب فایل APK، اثر انگشت آن را با مقدار زیر مقایسه کنید.'
          : undefined,
      checksum: config.apkUrl ? config.apkSha256 : undefined,
    },
    {
      id: 'ios',
      label: 'آیفون',
      steps: [
        { title: 'سایت را در Safari باز کنید', text: 'نصب روی آیفون فقط از Safari ممکن است.' },
        { title: 'دکمه‌ی اشتراک‌گذاری را بزنید', text: 'پایین صفحه، مربع با فلش رو به بالا.' },
        {
          title: '«Add to Home Screen» را انتخاب کنید',
          text: `آیکون ${BRAND.name} کنار برنامه‌هایتان می‌آید.`,
        },
      ],
      note: 'اعلان‌ها روی آیفون از iOS ۱۶٫۴ و فقط پس از نصب کار می‌کنند.',
      links: config.pwaUrl ? [{ label: 'باز کردن نسخه‌ی وب', href: config.pwaUrl }] : [],
    },
  ];
}
