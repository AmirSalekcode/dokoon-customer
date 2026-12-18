import type { FaqEntry } from '@/lib/supportApi';

/**
 * Courier FAQ. The courier contract has no FAQ endpoint yet (only the restaurants have `GET /r/faq`), so the
 * answers are app content until one exists (D-221 asks for admin-editable FAQ: contract note for KAN-269).
 * No phone, hour or limit lives here — those come from `GET /c/support/settings` — and the cash answer
 * states no settlement rule: the courier cash settlement is undecided (courier rule 5).
 */
export const COURIER_FAQ: FaqEntry[] = [
  {
    q: 'اگر مشتری جواب نداد چه کنم؟',
    a: 'دو بار تماس بگیرید، ۵ دقیقه صبر کنید و از صفحه‌ی سفارش «مشتری در دسترس نیست» را بزنید. اگر راهنمایی لازم داشتید از همان صفحه تماس فوری بگیرید یا تیکت ثبت کنید.',
  },
  {
    q: 'نقدی که از مشتری گرفتم چه می‌شود؟',
    a: 'در سفارش نقدی پول را از مشتری می‌گیرید و هنگام تحویل مبلغ دریافتی را وارد می‌کنید. اگر با مبلغ سفارش فرق داشت، مغایرت گزارش می‌شود. روش تسویه‌ی نقدی هنوز قطعی نشده و اعداد بخش درآمد نمونه‌اند.',
  },
  {
    q: 'چرا موقعیتم ثبت می‌شود؟',
    a: 'فقط وقتی آنلاین هستید یا سفارش دارید تا نزدیک‌ترین پیک پیشنهاد شود. با آفلاین شدن متوقف می‌شود.',
  },
  {
    q: 'مدرکم نزدیک انقضاست؛ چه کنم؟',
    a: 'از «حساب ← مدارک من» روی «بارگذاری مجدد» بزنید و عکس مدرک تازه را بفرستید. تا بررسی مدیر شهر وضعیت «در حال بررسی» است.',
  },
];
