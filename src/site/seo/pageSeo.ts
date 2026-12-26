import { formatMoney, formatNumber } from '@/lib/format';
import { buildPath } from '../router/routes';
import { faqJsonLd, restaurantJsonLd, type PageSeo } from './head';
import { BRAND } from '../../brand/index';

/**
 * What each data page says about itself (KAN-243), from its own data only: names, prices, pictures and
 * places come from the server, never from this file.
 */

interface Rest {
  id?: string;
  name?: string;
  sub?: string;
  coverUrl?: string;
  rating?: number;
  reviews?: number;
  etaMin?: number;
  etaMax?: number;
  address?: string;
  location?: { lat?: number; lng?: number };
  hours?: string;
  phone?: string;
}
interface Food {
  id?: string;
  title?: string;
  desc?: string;
  price?: number;
  imageUrl?: string;
}
interface Category {
  foods?: Food[];
}

const join = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join('؛ ');
const eta = (r: Rest) =>
  r.etaMin && r.etaMax
    ? `زمان رسیدن ${formatNumber(r.etaMin)} تا ${formatNumber(r.etaMax)} دقیقه`
    : undefined;

/** `/r/:id`, and its food sheet when `foodId` names a food of the menu. */
export function restaurantSeo(
  r: Rest,
  menu: Category[],
  foodId: string | undefined,
  origin: string,
): PageSeo {
  const name = r.name ?? '';
  const url = origin + buildPath('restaurant', { id: r.id ?? '' });
  const food = foodId ? menu.flatMap((c) => c.foods ?? []).find((f) => f.id === foodId) : undefined;
  const ld = [restaurantJsonLd(r, menu, url)];
  if (food?.title) {
    return {
      title: `${food.title} از ${name}`,
      description: join(
        food.desc,
        food.price ? `قیمت ${formatMoney(food.price)}` : undefined,
        `سفارش آنلاین از ${name} در ${BRAND.name}`,
      ),
      image: food.imageUrl || r.coverUrl,
      ogType: 'product',
      jsonLd: ld,
    };
  }
  return {
    title: name,
    description: join(
      r.sub && `${name}: ${r.sub}`,
      r.address,
      eta(r),
      `منو و قیمت‌ها و سفارش آنلاین در ${BRAND.name}`,
    ),
    image: r.coverUrl,
    ogType: 'restaurant.restaurant',
    jsonLd: ld,
  };
}

/** `/r/:id/info`. */
export function restaurantInfoSeo(r: Rest): PageSeo {
  const name = r.name ?? '';
  return {
    title: `اطلاعات ${name}`,
    description: join(`نشانی و ساعت کاری ${name}`, r.address, r.hours && `ساعت کاری ${r.hours}`),
    image: r.coverUrl,
    crumbs: [
      { name: BRAND.name, path: buildPath('home') },
      { name: 'رستوران‌ها', path: buildPath('restaurants') },
      { name, path: buildPath('restaurant', { id: r.id ?? '' }) },
      { name: `اطلاعات ${name}`, path: buildPath('restinfo', { id: r.id ?? '' }) },
    ],
  };
}

/** `/campaign/:id`. */
export const campaignSeo = (c: { title?: string; text?: string; imageUrl?: string }): PageSeo => ({
  title: c.title,
  description: c.text,
  image: c.imageUrl,
});

/**
 * `/restaurants`: a category is a page of its own (kept in the canonical); a text search or extra filters are
 * views of it, not indexed but followed.
 */
export function restaurantListSeo(opts: {
  categoryTitle?: string;
  cityName?: string;
  q?: string;
  filtered: boolean;
}): PageSeo {
  const inCity = opts.cityName ? ` در ${opts.cityName}` : '';
  const title = opts.q
    ? `جست‌وجوی «${opts.q}»`
    : opts.categoryTitle
      ? `رستوران‌های ${opts.categoryTitle}${inCity}`
      : opts.cityName
        ? `رستوران‌های ${opts.cityName}`
        : undefined;
  return {
    title,
    description: opts.categoryTitle
      ? `رستوران‌های ${opts.categoryTitle}${inCity} در ${BRAND.name}؛ منو، قیمت و سفارش آنلاین با زمان رسیدنی که خود رستوران اعلام می‌کند.`
      : undefined,
    noindex: !!opts.q || opts.filtered,
  };
}

/** `/search?q=`. */
export const searchSeo = (q: string | undefined): PageSeo | undefined =>
  q ? { title: `جست‌وجوی «${q}»` } : undefined;

/** `/faq`. */
export const faqSeo = (faqs: { q: string; a: string }[]): PageSeo | undefined =>
  faqs.length ? { jsonLd: [faqJsonLd(faqs)] } : undefined;
