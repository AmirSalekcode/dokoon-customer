import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { AppCard } from './AppCard/AppCard';
import { CookieBanner } from './CookieBanner/CookieBanner';
import { HeroOrderCard } from './HeroOrderCard/HeroOrderCard';
import { InstallGuide } from './InstallGuide/InstallGuide';
import { installGuides } from './InstallGuide/installGuides';
import { PartnerCard } from './PartnerCard/PartnerCard';
import { SocialLink } from './SocialLink/SocialLink';

// Story-only sample addresses; the site reads its links from the config.
const meta = { title: 'Site/Cards', parameters: { app: 'site', frame: 'full' } } satisfies Meta;
export default meta;
type S = StoryObj<typeof meta>;

export const Partner: S = {
  render: () => (
    <PartnerCard
      art="dk-chelo"
      title="رستوران‌دار هستید؟"
      points={['ثبت منو و قیمت', 'دریافت سفارش آنلاین', 'گزارش فروش']}
      cta={{ label: 'درخواست همکاری', href: '/apply?kind=restaurant' }}
    />
  ),
};

function Hero() {
  const [city, setCity] = useState('a');
  return (
    <HeroOrderCard
      eyebrow="بدون نصب هیچ برنامه‌ای"
      title="از همین سایت سفارش بده"
      text="شهر را انتخاب کن و رستوران‌ها را ببین."
      cityLabel="شهر شما"
      cities={[
        { id: 'a', name: 'شهر الف' },
        { id: 'b', name: 'شهر ب' },
      ]}
      cityId={city}
      onCity={setCity}
      cta={{ label: 'دیدن رستوران‌ها', href: '/restaurants' }}
      note="برای ثبت سفارش، ورود با شماره‌ی موبایل کافی است."
    />
  );
}
export const HeroOrder: S = { render: () => <Hero /> };

export const App: S = {
  render: () => (
    <AppCard
      eyebrow="پیشنهاد برای سفارش‌های همیشگی"
      title="اپ دکون را دانلود کن"
      text="سفارش سریع‌تر و اعلان وضعیت سفارش."
      stores={[
        { label: 'بازار', sub: 'اندروید', href: 'https://bazaar.example.test/x' },
        { label: 'مایکت', sub: 'اندروید', href: 'https://myket.example.test/x' },
      ]}
      more={{ label: 'آیفون دارید؟ نسخه‌ی وب را نصب کنید', href: '/install' }}
    />
  ),
};

export const Install: S = {
  render: () => (
    <InstallGuide
      label="راهنمای نصب"
      guides={installGuides({
        pwaUrl: 'https://app.example.test/',
        apkUrl: 'https://dl.example.test/dokoon.apk',
        apkSha256: 'a'.repeat(64),
        bazaarUrl: 'https://bazaar.example.test/x',
        myketUrl: 'https://myket.example.test/x',
      })}
    />
  ),
};

export const Social: S = {
  render: () => (
    <SocialLink
      title="تلگرام"
      handle="@sample"
      d="M21 4L3 11l6 2 2 6 4-5 5 4z"
      href="https://t.example.test"
    />
  ),
};

export const Cookie: S = {
  render: () => (
    <CookieBanner
      title="درباره‌ی کوکی‌ها"
      text="دکون برای سبد خرید و ورود از کوکی‌های ضروری استفاده می‌کند. کوکی‌های تحلیلی فقط با اجازه‌ی شما فعال می‌شوند."
      more={{ label: 'توضیح بیشتر', href: '/cookies' }}
    />
  ),
};
