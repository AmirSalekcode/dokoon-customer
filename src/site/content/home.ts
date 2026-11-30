import { buildPath } from '../router/routes';

/** Texts of the landing page (prototype-site/HomePage.dc.html). No figures, prices or contacts here. */
export const HOME = {
  hero: {
    eyebrow: 'سفارش غذا از رستوران‌های شهر خودتان',
    /** The middle part is painted in the accent colour. */
    title: ['غذای دلخواهت،', 'گرم و سریع', 'دم در خانه'],
    text: 'یکی را انتخاب کن: همین‌جا سفارش بده، یا اپ دکون را نصب کن.',
    hint: 'نمی‌دانی کدام؟ برای یک‌بار سفارش دادن، همین سایت کافی است. برای سفارش‌های مداوم، اپ راحت‌تر است.',
  },
  order: {
    eyebrow: 'بدون نصب هیچ برنامه‌ای',
    title: 'از همین سایت سفارش بده',
    text: 'شهر را انتخاب کن، رستوران‌ها را ببین و سفارش را آنلاین یا نقدی ثبت کن.',
    cityLabel: 'شهر شما',
    cta: 'دیدن رستوران‌ها',
  },
  app: {
    eyebrow: 'پیشنهاد برای سفارش‌های همیشگی',
    title: 'اپ دکون را نصب کن',
    text: 'سفارش سریع‌تر، پیگیری وضعیت سفارش و دسترسی از صفحه‌ی اصلی گوشی.',
    more: 'راهنمای نصب',
  },
  marqueeLabel: 'غذاهای پرطرفدار',
  dishes: [
    { art: 'dk-kebab', label: 'چلوکباب' },
    { art: 'dk-pizza', label: 'پیتزا' },
    { art: 'dk-burger', label: 'برگر' },
    { art: 'dk-cafe', label: 'کافه' },
    { art: 'dk-stew', label: 'خورش' },
    { art: 'dk-salad', label: 'سالاد' },
    { art: 'dk-cake', label: 'دسر' },
    { art: 'dk-drink', label: 'نوشیدنی' },
  ],
  statsLabel: 'دکون در یک نگاه',
  features: {
    eyebrow: 'چرا دکون',
    title: 'چهار دلیل برای سفارش از دکون',
    text: 'ساده، سریع و از رستوران‌های شهر خودتان',
    cards: [
      {
        icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
        title: 'تحویل سریع',
        text: 'پیک موتوری از همان شهر خودتان، تا غذا گرم برسد.',
        tone: 'orange',
        art: 'dk-fries',
      },
      {
        icon: 'M5 4h14v16l-3-2-2 2-2-2-2 2-2-2-3 2z',
        title: 'پرداخت راحت',
        text: 'آنلاین، یا نقدی هنگام تحویل اگر رستوران بپذیرد.',
        tone: 'plain',
      },
      {
        icon: 'M5 12l5 5 9-10',
        title: 'پیگیری سفارش',
        text: 'مرحله‌های سفارش را از تأیید تا تحویل ببینید.',
        tone: 'dark',
      },
      {
        icon: 'M4 10l1-5h14l1 5M5 10v9h14v-9M9 19v-5h6v5',
        title: 'رستوران‌های محلی',
        text: 'غذای تازه از رستوران‌های شهر خودتان؛ از کباب سنتی تا پیتزا و کافه.',
        tone: 'soft',
        art: 'dk-kebab',
      },
    ],
  },
  steps: {
    eyebrow: 'چطور کار می‌کند',
    title: 'سه قدم تا غذا',
    text: 'ساده و بدون پیچیدگی',
    cards: [
      {
        art: 'dk-all',
        title: 'رستوران را انتخاب کن',
        text: 'شهرت را بگو و از بین رستوران‌ها و غذاها انتخاب کن.',
      },
      { art: 'dk-chelo', title: 'سفارش را ثبت کن', text: 'آدرس را وارد کن و آنلاین یا نقدی پرداخت کن.' },
      { art: 'dk-fries', title: 'دم در تحویل بگیر', text: 'وضعیت سفارش را دنبال کن تا غذا برسد.' },
    ],
  },
  restaurants: {
    eyebrow: 'رستوران‌ها',
    title: 'رستوران‌های شهر شما',
    text: 'چند نمونه از رستوران‌هایی که سفارش می‌گیرند',
    all: 'دیدن همه‌ی رستوران‌ها',
    emptyTitle: 'رستورانی پیدا نشد',
    emptyText: 'در این شهر هنوز رستوران بازی نیست.',
  },
  install: { eyebrow: 'نصب اپ', title: 'راهنمای نصب اپ', text: 'هر گوشی روش خودش را دارد', tabs: 'روش نصب' },
  partners: {
    eyebrow: 'همکاری',
    title: 'با دکون همکاری کنید',
    text: 'برای رستوران‌ها و پیک‌های موتوری',
    cards: [
      {
        art: 'dk-kebab',
        title: 'رستوران دارید؟',
        points: ['سفارش‌های بیشتر از شهر خودتان', 'کمیسیون شفاف', 'پنل ساده روی موبایل و کامپیوتر'],
        cta: {
          label: 'درخواست همکاری رستوران',
          href: buildPath('apply', {}, { kind: 'restaurant' }),
        },
      },
      {
        art: 'dk-fries',
        title: 'پیک موتوری شوید',
        points: ['ساعت کار آزاد', 'درآمد قابل مشاهده', 'کار در شهر خودتان'],
        cta: { label: 'ثبت‌نام پیک', href: buildPath('apply', {}, { kind: 'courier' }) },
      },
    ],
  },
  faq: { eyebrow: 'کمک', title: 'سؤالات پرتکرار' },
} as const;
