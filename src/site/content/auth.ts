import { BRAND } from '@/brand';

/** Copy of the sign-in brand panel (design v2, KAN-195). */
export const authBrand = {
  label: BRAND.name,
  slogan: 'سفارش غذا از رستوران‌های شهر شما',
  perks: [
    { icon: 'bag', text: 'منوی کامل رستوران‌ها با قیمت روز' },
    { icon: 'card', text: 'پرداخت آنلاین یا نقدی هنگام تحویل' },
    { icon: 'clock', text: 'زمان رسیدن سفارش را خود رستوران اعلام می‌کند' },
  ],
} as const;
