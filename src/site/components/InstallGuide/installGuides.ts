import type { SiteConfig } from '@/site/config/site';
import type { Guide } from './InstallGuide';

/** The site's install instructions. Links and the checksum come from the config; empty ones are left out. */
export function installGuides(config: SiteConfig): Guide[] {
  const guides: Guide[] = [
    {
      id: 'ios',
      label: 'آیفون',
      steps: [
        { title: 'سایت را در Safari باز کنید', text: 'نصب روی آیفون فقط از Safari ممکن است.' },
        { title: 'دکمه‌ی اشتراک‌گذاری را بزنید', text: 'پایین صفحه، مربع با فلش رو به بالا.' },
        { title: '«Add to Home Screen» را انتخاب کنید', text: 'آیکون دکون کنار برنامه‌هایتان می‌آید.' },
      ],
      note: 'اعلان‌ها روی آیفون از iOS ۱۶٫۴ و فقط پس از نصب کار می‌کنند.',
      links: config.pwaUrl ? [{ label: 'باز کردن نسخه‌ی وب', href: config.pwaUrl }] : [],
    },
  ];
  if (config.apkUrl) {
    guides.push({
      id: 'apk',
      label: 'نصب مستقیم اندروید',
      steps: [
        { title: 'فایل APK را دانلود کنید', text: 'فقط از همین صفحه‌ی رسمی.' },
        { title: 'اجازه‌ی نصب بدهید', text: 'اندروید برای نصب از مرورگر اجازه می‌خواهد.' },
        { title: 'برنامه را نصب و باز کنید', text: 'با شماره‌ی موبایل وارد شوید.' },
      ],
      note: config.apkSha256 ? 'پیش از نصب، اثر انگشت فایل را با مقدار زیر مقایسه کنید.' : undefined,
      checksum: config.apkSha256,
      links: [{ label: 'دانلود APK', href: config.apkUrl }],
    });
  }
  const stores = [
    config.bazaarUrl && { label: 'دریافت از بازار', href: config.bazaarUrl },
    config.myketUrl && { label: 'دریافت از مایکت', href: config.myketUrl },
  ].filter((l) => !!l);
  if (stores.length > 0) {
    guides.push({
      id: 'stores',
      label: 'بازار و مایکت',
      steps: [
        { title: 'صفحه‌ی دکون را باز کنید', text: 'در بازار یا مایکت.' },
        { title: 'دکمه‌ی نصب را بزنید', text: 'به‌روزرسانی‌ها هم از همان‌جا می‌رسند.' },
      ],
      links: stores,
    });
  }
  return guides;
}
