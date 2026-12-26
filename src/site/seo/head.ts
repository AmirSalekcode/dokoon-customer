import { normalizeDigits } from '../../lib/format';
import { buildPath, ROUTES, type Params, type RouteName } from '../router/routes';
import { BRAND } from '../../brand/index';
import { PAGE_META } from './pageMeta';

/**
 * The whole `<head>` of a site page (KAN-243): title, description, canonical, OpenGraph, Twitter card, robots
 * and JSON-LD, built from the route and, once loaded, the page's own data (a restaurant, a food, a campaign).
 * Pure builders plus one writer, so every rule is unit-tested.
 */

export type JsonLd = Record<string, unknown> & { '@type': string };

/** What a page knows about itself once its data is in. */
export interface PageSeo {
  title?: string;
  description?: string;
  /** Absolute http(s) URL or a site path; anything else (an `art:` reference) falls back to the default image. */
  image?: string;
  ogType?: 'website' | 'restaurant.restaurant' | 'product';
  /** A filtered or searched list: not indexed, links still followed. */
  noindex?: boolean;
  /** Its own breadcrumb trail, when the route parents' generic titles are not enough. */
  crumbs?: { name: string; path: string }[];
  /** Page-specific structured data (Restaurant, FAQPage). */
  jsonLd?: JsonLd[];
}

export interface Head {
  title: string;
  description: string;
  canonical: string;
  robots: string;
  og: Record<string, string>;
  twitter: Record<string, string>;
  jsonLd: JsonLd[];
}

export interface RouteRef {
  name: RouteName | null;
  params: Params;
  query: Params;
}

export const DEFAULT_IMAGE = '/og-image.png';
const CONTEXT = 'https://schema.org';
/** Query keys that name content (kept in the canonical); everything else (tracking, overlays, sort) is dropped. */
const CANONICAL_QUERY: Partial<Record<RouteName, string[]>> = {
  restaurants: ['cat'],
  restaurant: ['food'],
};

const absolute = (origin: string, image: string | undefined): string => {
  if (image && /^https?:\/\//i.test(image)) return image;
  if (image?.startsWith('/') && !image.startsWith('//')) return origin + image;
  return origin + DEFAULT_IMAGE;
};

function canonicalOf(origin: string, ref: RouteRef): string {
  if (!ref.name) return origin + '/';
  const keep: Record<string, string> = {};
  for (const k of CANONICAL_QUERY[ref.name] ?? []) if (ref.query[k]) keep[k] = ref.query[k];
  return origin + buildPath(ref.name, ref.params, keep);
}

function crumbsOf(ref: RouteRef & { name: RouteName }, title: string): { name: string; path: string }[] {
  const chain: RouteName[] = [];
  for (let n: RouteName | null = ref.name; n; n = ROUTES[n].parent) chain.unshift(n);
  return chain.map((n) => ({
    name: n === ref.name ? title : n === 'home' ? BRAND.name : PAGE_META[n].title,
    path: buildPath(n, ref.params),
  }));
}

const breadcrumbJsonLd = (origin: string, crumbs: { name: string; path: string }[]): JsonLd => ({
  '@context': CONTEXT,
  '@type': 'BreadcrumbList',
  itemListElement: crumbs.map((c, i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name: c.name,
    item: origin + c.path,
  })),
});

const homeJsonLd = (origin: string): JsonLd[] => [
  {
    '@context': CONTEXT,
    '@type': 'Organization',
    name: BRAND.name,
    url: origin + '/',
    logo: origin + '/icons/icon-512.png',
  },
  {
    '@context': CONTEXT,
    '@type': 'WebSite',
    name: BRAND.name,
    url: origin + '/',
    inLanguage: 'fa-IR',
    potentialAction: {
      '@type': 'SearchAction',
      target: `${origin}/restaurants?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  },
];

/** Builds the head of `ref`; `page` is what the page knows about itself, `opts.noindexAll` marks a demo build. */
export function buildHead(
  ref: RouteRef,
  origin: string,
  page: PageSeo = {},
  opts: { noindexAll?: boolean } = {},
): Head {
  const meta = ref.name ? PAGE_META[ref.name] : null;
  const name = page.title || meta?.title || 'صفحه پیدا نشد';
  const title = `${name} | ${BRAND.name}`;
  const description = page.description || meta?.description || PAGE_META.home.description!;
  const canonical = canonicalOf(origin, ref);
  const indexed = !!meta?.index && !opts.noindexAll;
  const robots = !indexed ? 'noindex, nofollow' : page.noindex ? 'noindex, follow' : 'index, follow';
  const image = absolute(origin, page.image);

  const jsonLd: JsonLd[] = [];
  if (meta?.index && ref.name) {
    if (ref.name === 'home') jsonLd.push(...homeJsonLd(origin));
    else jsonLd.push(breadcrumbJsonLd(origin, page.crumbs ?? crumbsOf({ ...ref, name: ref.name }, name)));
    jsonLd.push(...(page.jsonLd ?? []));
  }

  return {
    title,
    description,
    canonical,
    robots,
    og: {
      'og:type': page.ogType ?? 'website',
      'og:site_name': BRAND.name,
      'og:locale': 'fa_IR',
      'og:title': title,
      'og:description': description,
      'og:url': canonical,
      'og:image': image,
    },
    twitter: {
      'twitter:card': 'summary_large_image',
      'twitter:title': title,
      'twitter:description': description,
      'twitter:image': image,
    },
    jsonLd,
  };
}

// ── structured data from page data ──────────────────────────────────────────

interface RestaurantData {
  id?: string;
  name?: string;
  sub?: string;
  coverUrl?: string;
  rating?: number;
  reviews?: number;
  address?: string;
  location?: { lat?: number; lng?: number };
  hours?: string;
  phone?: string;
}
interface MenuData {
  foods?: { price?: number }[];
}

/** «۱۱:۰۰ تا ۲۳:۰۰» → `Mo-Su 11:00-23:00`; anything else → undefined (left out). */
export function toOpeningHours(hours: string | undefined): string | undefined {
  const m = /(\d{1,2}):(\d{2})\D+?(\d{1,2}):(\d{2})/.exec(normalizeDigits(hours ?? ''));
  if (!m) return undefined;
  const t = (h: string, min: string) => `${h.padStart(2, '0')}:${min}`;
  return `Mo-Su ${t(m[1], m[2])}-${t(m[3], m[4])}`;
}

export function restaurantJsonLd(r: RestaurantData, menu: MenuData[], url: string): JsonLd {
  const prices = menu.flatMap((c) => c.foods ?? []).flatMap((f) => (f.price ? [f.price] : []));
  const cuisine = (r.sub ?? '')
    .split(/[،,]/)
    .map((x) => x.trim())
    .filter(Boolean);
  const ld: JsonLd = { '@context': CONTEXT, '@type': 'Restaurant', name: r.name ?? '', url, menu: url };
  if (r.coverUrl && /^https?:\/\//i.test(r.coverUrl)) ld.image = r.coverUrl;
  if (cuisine.length) ld.servesCuisine = cuisine;
  if (r.address) ld.address = { '@type': 'PostalAddress', streetAddress: r.address, addressCountry: 'IR' };
  if (r.location?.lat != null && r.location.lng != null)
    ld.geo = { '@type': 'GeoCoordinates', latitude: r.location.lat, longitude: r.location.lng };
  const hours = toOpeningHours(r.hours);
  if (hours) ld.openingHours = hours;
  if (r.rating && r.reviews)
    ld.aggregateRating = { '@type': 'AggregateRating', ratingValue: r.rating, reviewCount: r.reviews };
  if (prices.length) ld.priceRange = `${Math.min(...prices)}-${Math.max(...prices)} IRT`;
  if (r.phone) ld.telephone = r.phone;
  return ld;
}

export const faqJsonLd = (faqs: { q: string; a: string }[]): JsonLd => ({
  '@context': CONTEXT,
  '@type': 'FAQPage',
  mainEntity: faqs.map((f) => ({
    '@type': 'Question',
    name: f.q,
    acceptedAnswer: { '@type': 'Answer', text: f.a },
  })),
});

// ── writing the head ────────────────────────────────────────────────────────

function upsertMeta(doc: Document, attr: 'name' | 'property', key: string, content: string) {
  let tag = doc.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!tag) {
    tag = doc.createElement('meta');
    tag.setAttribute(attr, key);
    doc.head.append(tag);
  }
  tag.content = content;
}

/** JSON for a script data block: `<` is escaped, so no value can close the tag. */
export const jsonForScript = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

/** Writes `head` into the document: one tag of each kind, the previous page's structured data removed. */
export function applyHead(doc: Document, head: Head): void {
  doc.title = head.title;
  upsertMeta(doc, 'name', 'description', head.description);
  upsertMeta(doc, 'name', 'robots', head.robots);
  for (const [k, v] of Object.entries(head.og)) upsertMeta(doc, 'property', k, v);
  for (const [k, v] of Object.entries(head.twitter)) upsertMeta(doc, 'name', k, v);
  let link = doc.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = doc.createElement('link');
    link.rel = 'canonical';
    doc.head.append(link);
  }
  link.href = head.canonical;
  doc.head.querySelectorAll('script[type="application/ld+json"]').forEach((s) => s.remove());
  for (const item of head.jsonLd) {
    const script = doc.createElement('script');
    script.type = 'application/ld+json';
    script.textContent = jsonForScript(item);
    doc.head.append(script);
  }
}
