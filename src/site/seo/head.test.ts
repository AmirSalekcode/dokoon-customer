import { afterEach, describe, expect, it } from 'vitest';
import { applyHead, buildHead, faqJsonLd, restaurantJsonLd, toOpeningHours } from './head';
import { BRAND } from '@/brand';

// KAN-243: every page's head is built from its own data: title, description, canonical, OpenGraph, Twitter,
// robots and JSON-LD.
const ORIGIN = 'https://loghmechiapp.ir';

afterEach(() => {
  document.head.replaceChildren();
  document.title = '';
});

const meta = (sel: string) => document.head.querySelector(sel)?.getAttribute('content');

describe('buildHead', () => {
  it('home: brand title, Organization and WebSite with a search action', () => {
    const h = buildHead({ name: 'home', params: {}, query: {} }, ORIGIN);
    expect(h.title).toBe(`سفارش آنلاین غذا | ${BRAND.name}`);
    expect(h.canonical).toBe(`${ORIGIN}/`);
    expect(h.robots).toBe('index, follow');
    const types = h.jsonLd.map((x) => x['@type']);
    expect(types).toEqual(['Organization', 'WebSite']);
    const site = h.jsonLd[1] as unknown as { potentialAction: { target: string; 'query-input': string } };
    expect(site.potentialAction.target).toBe(`${ORIGIN}/restaurants?q={search_term_string}`);
    expect(site.potentialAction['query-input']).toBe('required name=search_term_string');
  });

  it('the canonical drops tracking and overlay params, keeping only what names the content', () => {
    const list = buildHead(
      {
        name: 'restaurants',
        params: {},
        query: { cat: 'iranian', utm_source: 'x', fbclid: 'y', sort: 'eta' },
      },
      ORIGIN,
    );
    expect(list.canonical).toBe(`${ORIGIN}/restaurants?cat=iranian`);
    const food = buildHead(
      { name: 'restaurant', params: { id: 'naghsh' }, query: { food: 'f1', gclid: 'z', dlg: '1' } },
      ORIGIN,
    );
    expect(food.canonical).toBe(`${ORIGIN}/r/naghsh?food=f1`);
    expect(buildHead({ name: 'about', params: {}, query: { ref: 'abc' } }, ORIGIN).canonical).toBe(
      `${ORIGIN}/about`,
    );
  });

  it('OpenGraph and Twitter follow the page; images are absolute, with a default', () => {
    const h = buildHead({ name: 'about', params: {}, query: {} }, ORIGIN);
    expect(h.og).toMatchObject({
      'og:title': `درباره‌ی ما | ${BRAND.name}`,
      'og:url': `${ORIGIN}/about`,
      'og:type': 'website',
      'og:locale': 'fa_IR',
      'og:site_name': BRAND.name,
      'og:image': `${ORIGIN}/og-image.png`,
    });
    expect(h.og['og:description']).toBe(h.description);
    expect(h.twitter['twitter:card']).toBe('summary_large_image');

    const own = buildHead({ name: 'restaurant', params: { id: 'a' }, query: {} }, ORIGIN, {
      title: 'کافه',
      image: 'https://cdn.example.test/a.jpg',
    });
    expect(own.og['og:image']).toBe('https://cdn.example.test/a.jpg');
    // an in-app art reference is not a URL a crawler can fetch
    const art = buildHead({ name: 'restaurant', params: { id: 'a' }, query: {} }, ORIGIN, {
      image: 'art:dk-chelo',
    });
    expect(art.og['og:image']).toBe(`${ORIGIN}/og-image.png`);
  });

  it('private, transactional and unknown pages are noindex and carry no structured data', () => {
    for (const name of [
      'cart',
      'checkout',
      'payreturn',
      'orders',
      'account',
      'login',
      'setup',
      'panel',
    ] as const) {
      const h = buildHead({ name, params: {}, query: {} }, ORIGIN);
      expect(h.robots, name).toBe('noindex, nofollow');
      expect(h.jsonLd, name).toEqual([]);
    }
    expect(buildHead({ name: null, params: {}, query: {} }, ORIGIN).robots).toBe('noindex, nofollow');
    expect(buildHead({ name: 'search', params: {}, query: {} }, ORIGIN).robots).toBe('noindex, nofollow');
  });

  it('a page can ask for noindex (a filtered or searched list) and still be followed', () => {
    const h = buildHead({ name: 'restaurants', params: {}, query: { q: 'کباب' } }, ORIGIN, { noindex: true });
    expect(h.robots).toBe('noindex, follow');
  });

  it('a demo build is never indexed', () => {
    const h = buildHead({ name: 'about', params: {}, query: {} }, ORIGIN, undefined, { noindexAll: true });
    expect(h.robots).toBe('noindex, nofollow');
  });

  it('inner indexed pages get a breadcrumb from the route parents', () => {
    const h = buildHead({ name: 'restaurant', params: { id: 'naghsh' }, query: {} }, ORIGIN, {
      title: 'کباب‌سرای نقش‌جهان',
    });
    const crumbs = h.jsonLd.find((x) => x['@type'] === 'BreadcrumbList') as unknown as {
      itemListElement: { position: number; name: string; item: string }[];
    };
    expect(crumbs.itemListElement).toEqual([
      { '@type': 'ListItem', position: 1, name: BRAND.name, item: `${ORIGIN}/` },
      { '@type': 'ListItem', position: 2, name: 'رستوران‌ها', item: `${ORIGIN}/restaurants` },
      { '@type': 'ListItem', position: 3, name: 'کباب‌سرای نقش‌جهان', item: `${ORIGIN}/r/naghsh` },
    ]);
  });
});

describe('structured data builders', () => {
  const r = {
    id: 'naghsh',
    name: 'کباب‌سرای نقش‌جهان',
    sub: 'کباب، چلو، خورشت',
    coverUrl: 'https://cdn.example.test/n.jpg',
    rating: 4.8,
    reviews: 245,
    address: 'شهرضا، خیابان امام',
    location: { lat: 32.01, lng: 51.86 },
    hours: '۱۱:۰۰ تا ۲۳:۰۰',
    phone: '03100000001',
  };
  const menu = [{ foods: [{ price: 120000 }, { price: 450000 }] }, { foods: [{ price: 90000 }] }];

  it('Restaurant from the restaurant and its menu', () => {
    const ld = restaurantJsonLd(r, menu, `${ORIGIN}/r/naghsh`);
    expect(ld).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'Restaurant',
      name: r.name,
      url: `${ORIGIN}/r/naghsh`,
      menu: `${ORIGIN}/r/naghsh`,
      image: r.coverUrl,
      servesCuisine: ['کباب', 'چلو', 'خورشت'],
      address: { '@type': 'PostalAddress', streetAddress: r.address, addressCountry: 'IR' },
      geo: { '@type': 'GeoCoordinates', latitude: 32.01, longitude: 51.86 },
      openingHours: 'Mo-Su 11:00-23:00',
      aggregateRating: { '@type': 'AggregateRating', ratingValue: 4.8, reviewCount: 245 },
      priceRange: '90000-450000 IRT',
      telephone: r.phone,
    });
  });

  it('leaves out what the data does not have', () => {
    const ld = restaurantJsonLd(
      { id: 'x', name: 'x', coverUrl: 'art:dk-cafe', reviews: 0, hours: 'هر روز' },
      [],
      'u',
    );
    expect(ld).not.toHaveProperty('image');
    expect(ld).not.toHaveProperty('aggregateRating');
    expect(ld).not.toHaveProperty('openingHours');
    expect(ld).not.toHaveProperty('priceRange');
  });

  it('reads Persian opening hours', () => {
    expect(toOpeningHours('۱۱:۰۰ تا ۲۳:۰۰')).toBe('Mo-Su 11:00-23:00');
    expect(toOpeningHours('9:30 - 22:00')).toBe('Mo-Su 09:30-22:00');
    expect(toOpeningHours('تعطیل')).toBeUndefined();
  });

  it('FAQPage from the questions', () => {
    expect(faqJsonLd([{ q: 'چطور؟', a: 'این‌طور.' }])).toEqual({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        { '@type': 'Question', name: 'چطور؟', acceptedAnswer: { '@type': 'Answer', text: 'این‌طور.' } },
      ],
    });
  });
});

describe('applyHead', () => {
  it('writes one of each tag and replaces them on the next page', () => {
    applyHead(document, buildHead({ name: 'home', params: {}, query: {} }, ORIGIN));
    applyHead(document, buildHead({ name: 'about', params: {}, query: {} }, ORIGIN));
    expect(document.title).toBe(`درباره‌ی ما | ${BRAND.name}`);
    expect(document.head.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
    expect(document.head.querySelector('link[rel="canonical"]')).toHaveAttribute('href', `${ORIGIN}/about`);
    expect(document.head.querySelectorAll('meta[property="og:title"]')).toHaveLength(1);
    expect(meta('meta[property="og:url"]')).toBe(`${ORIGIN}/about`);
    expect(meta('meta[name="twitter:card"]')).toBe('summary_large_image');
    expect(meta('meta[name="robots"]')).toBe('index, follow');
    // home's Organization/WebSite are gone; about has its breadcrumb only
    const scripts = document.head.querySelectorAll('script[type="application/ld+json"]');
    expect(scripts).toHaveLength(1);
    expect(JSON.parse(scripts[0].textContent ?? '')['@type']).toBe('BreadcrumbList');
  });

  it('structured data cannot close its script tag', () => {
    applyHead(document, {
      ...buildHead({ name: 'faq', params: {}, query: {} }, ORIGIN),
      jsonLd: [faqJsonLd([{ q: '</script><script>alert(1)</script>', a: 'x' }])],
    });
    const script = document.head.querySelector('script[type="application/ld+json"]')!;
    expect(script.textContent).not.toContain('</script>');
    expect(script.textContent).toContain('\\u003c/script>');
    expect(JSON.parse(script.textContent ?? '').mainEntity[0].name).toBe(
      '</script><script>alert(1)</script>',
    );
    expect(document.head.querySelectorAll('script')).toHaveLength(1);
  });
});
