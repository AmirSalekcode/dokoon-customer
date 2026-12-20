import type { MismatchType, PaymentState } from './states';

/**
 * «قوانین همه‌ی حالت‌های پرداخت» (prototype `payRules`, KAN-222) as plain data: the page renders it as text only
 * (no HTML injection). `state` / `mismatch` tag the rows that explain one server state or mismatch type, so a
 * test can prove that every one of them has a rule.
 */
export interface RuleRow {
  title: string;
  text: string;
  state?: PaymentState;
  mismatch?: MismatchType;
}
export interface RuleSection {
  heading: string;
  rows: readonly RuleRow[];
}

export const RULES_NOTE =
  'اصل ثابت: هر بازپرداخت فقط به همان کارتی برمی‌گردد که با آن پرداخت شده است. کارت دیگری پذیرفته نمی‌شود. شماره‌ی کامل کارت را فقط درگاه نگه می‌دارد؛ ما شماره‌ی پوشانده، بانک و شماره‌ی مرجع را ذخیره می‌کنیم و بازپرداخت با همان مرجع انجام می‌شود.';

export const PAYMENT_RULES: readonly RuleSection[] = [
  {
    heading: 'پرداخت و تأیید',
    rows: [
      {
        title: '۱. موفق و تأییدشده',
        text: 'سفارش ثبت و برای رستوران ارسال می‌شود.',
        state: 'SUCCESS',
      },
      {
        title: '۲. ناموفق، پولی کسر نشده',
        text: 'سفارش ثبت نمی‌شود. مشتری می‌تواند دوباره پرداخت کند.',
        state: 'FAILED',
      },
      {
        title: '۳. نتیجه نامشخص (قطع شدن ارتباط)',
        text: 'سفارش به رستوران نمی‌رود. هر ۳۰ ثانیه تا ۱۰ دقیقه استعلام می‌شود؛ بعد از آن در «نیازمند اقدام» می‌آید.',
        state: 'PENDING',
      },
      {
        title: '۴. کسر شد ولی تأیید نشد',
        text: '۳۰ دقیقه استعلام خودکار. ناموفق: بانک خودش به همان کارت برمی‌گرداند (تا ۷۲ ساعت کاری). موفق: سفارش ثبت می‌شود یا مبلغ به همان کارت برمی‌گردد.',
        state: 'CHARGED_UNVERIFIED',
      },
    ],
  },
  {
    heading: 'مغایرت‌ها (مغایرت‌گیری روزانه با درگاه)',
    rows: [
      {
        title: '۵. کسر شد ولی سفارش ثبت نشد',
        text: 'خطای ما. بازپرداخت کامل به همان کارت ظرف ۲۴ ساعت و پیامک به مشتری.',
        mismatch: 'CHARGED_WITHOUT_ORDER',
      },
      {
        title: '۶. تأیید شد ولی به حساب ما نرسید',
        text: 'سفارش عادی ادامه می‌یابد و سهم رستوران پرداخت می‌شود. با درگاه پیگیری می‌کنیم و تا رسیدن پول، مغایرت باز می‌ماند.',
        mismatch: 'VERIFIED_WITHOUT_SETTLEMENT',
      },
      {
        title: '۷. پرداخت تکراری',
        text: 'یک پرداخت معتبر می‌ماند؛ دیگری به همان کارت برمی‌گردد.',
        mismatch: 'DUPLICATE',
      },
    ],
  },
  {
    heading: 'بازپرداخت',
    rows: [
      {
        title: '۸. لغو، تحویل‌نشدن یا هر دلیل دیگر',
        text: 'کامل یا جزئی، فقط به همان کارت. دلیل و رمز عبور ادمین لازم است و در گزارش فعالیت ثبت می‌شود. بازگشت به کارت معمولاً تا ۷۲ ساعت کاری طول می‌کشد.',
        state: 'REFUND_PENDING',
      },
      {
        title: '۹. بانک برگشت را نپذیرد (کارت بسته شده)',
        text: 'درگاه و بانک پول را به صاحب همان حساب می‌رسانند. ما کارت یا شبای دیگری نمی‌گیریم؛ مرجع را به مشتری می‌دهیم. بعد از تأیید برگشت، پرداخت «به کارت مشتری برگشت» می‌شود.',
        state: 'REFUNDED',
      },
      {
        title: '۱۰. پرداخت نقدی',
        text: 'پرداخت آنلاینی نیست؛ بازپرداخت آنلاین هم ندارد و نتیجه‌ی بازپرداخت یک کد تخفیف شخصی است.',
        state: 'CASH',
      },
      {
        title: '۱۱. درگاه قطع شد',
        text: 'اگر درگاه اصلی پاسخ ندهد، درگاه فعال بعدی انتخاب می‌شود. بازپرداخت هر پرداخت همیشه از درگاهِ همان پرداخت انجام می‌شود.',
      },
    ],
  },
];
