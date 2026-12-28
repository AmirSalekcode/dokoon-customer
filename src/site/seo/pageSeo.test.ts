import { describe, expect, it } from 'vitest';
import {
  campaignSeo,
  faqSeo,
  restaurantInfoSeo,
  restaurantListSeo,
  restaurantSeo,
  searchSeo,
} from './pageSeo';

// KAN-243: a data page describes itself from its own data.
const ORIGIN = 'https://loghmechiapp.ir';
const r = {
  id: 'naghsh',
  name: 'کباب‌سرای نقش‌جهان',
  sub: 'کباب، چلو',
  coverUrl: 'https://cdn.example.test/n.jpg',
  etaMin: 25,
  etaMax: 35,
  address: 'شهرضا، خیابان امام',
  hours: '۱۱:۰۰ تا ۲۳:۰۰',
};
const menu = [
  {
    foods: [
      {
        id: 'f1',
        title: 'چلوکباب',
        desc: 'دو سیخ کوبیده',
        price: 320000,
        imageUrl: 'https://cdn.example.test/f1.jpg',
      },
    ],
  },
];

describe('page SEO from page data', () => {
  it('a restaurant: its name, cuisine, address, delivery time, picture and Restaurant data', () => {
    const seo = restaurantSeo(r, menu, undefined, ORIGIN);
    expect(seo.title).toBe(r.name);
    expect(seo.description).toContain('کباب‌سرای نقش‌جهان: کباب، چلو');
    expect(seo.description).toContain(r.address);
    expect(seo.description).toContain('۲۵ تا ۳۵ دقیقه');
    expect(seo.image).toBe(r.coverUrl);
    expect(seo.ogType).toBe('restaurant.restaurant');
    expect(seo.jsonLd?.[0]).toMatchObject({ '@type': 'Restaurant', url: `${ORIGIN}/r/naghsh` });
  });

  it('a food sheet: the food, its price and picture', () => {
    const seo = restaurantSeo(r, menu, 'f1', ORIGIN);
    expect(seo.title).toBe('چلوکباب از کباب‌سرای نقش‌جهان');
    expect(seo.description).toContain('دو سیخ کوبیده');
    expect(seo.description).toContain('۳۲۰٬۰۰۰ تومان');
    expect(seo.image).toBe('https://cdn.example.test/f1.jpg');
    // an unknown food id is the restaurant itself
    expect(restaurantSeo(r, menu, 'nope', ORIGIN).title).toBe(r.name);
  });

  it('restaurant info names the restaurant and its breadcrumb', () => {
    const seo = restaurantInfoSeo(r);
    expect(seo.title).toBe('اطلاعات کباب‌سرای نقش‌جهان');
    expect(seo.description).toContain('ساعت کاری ۱۱:۰۰ تا ۲۳:۰۰');
    expect(seo.crumbs?.map((c) => c.path)).toEqual(['/', '/restaurants', '/r/naghsh', '/r/naghsh/info']);
  });

  it('a campaign from its own title, text and picture', () => {
    expect(campaignSeo({ title: 'جشنواره', text: 'تخفیف', imageUrl: 'https://x.test/c.jpg' })).toEqual({
      title: 'جشنواره',
      description: 'تخفیف',
      image: 'https://x.test/c.jpg',
    });
  });

  it('the restaurant list: a category is indexed, a search or filter is not', () => {
    const cat = restaurantListSeo({ categoryTitle: 'ایرانی', cityName: 'شهرضا', filtered: false });
    expect(cat.title).toBe('رستوران‌های ایرانی در شهرضا');
    expect(cat.description).toContain('ایرانی');
    expect(cat.noindex).toBe(false);
    expect(restaurantListSeo({ cityName: 'شهرضا', filtered: false }).title).toBe('رستوران‌های شهرضا');
    expect(restaurantListSeo({ filtered: false }).title).toBeUndefined();
    expect(restaurantListSeo({ q: 'پیتزا', filtered: false })).toMatchObject({
      title: 'جست‌وجوی «پیتزا»',
      noindex: true,
    });
    expect(restaurantListSeo({ filtered: true }).noindex).toBe(true);
  });

  it('search and FAQ', () => {
    expect(searchSeo('')).toBeUndefined();
    expect(searchSeo('کباب')?.title).toBe('جست‌وجوی «کباب»');
    expect(faqSeo([])).toBeUndefined();
    expect(faqSeo([{ q: 'س', a: 'ج' }])?.jsonLd?.[0]['@type']).toBe('FAQPage');
  });
});
