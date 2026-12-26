import { expect, test, type Page } from '@playwright/test';
import { BRAND } from '../src/brand/index';

// KAN-243: every page's head matches the page: title, description, canonical, robots, OpenGraph and JSON-LD.
const ORIGIN = `https://${BRAND.domain}`;

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

const head = (page: Page) =>
  page.evaluate(() => {
    const meta = (sel: string) => document.head.querySelector(sel)?.getAttribute('content') ?? null;
    return {
      title: document.title,
      description: meta('meta[name="description"]'),
      robots: meta('meta[name="robots"]'),
      canonical: document.head.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? null,
      canonicals: document.head.querySelectorAll('link[rel="canonical"]').length,
      ogTitle: meta('meta[property="og:title"]'),
      ogUrl: meta('meta[property="og:url"]'),
      ogImage: meta('meta[property="og:image"]'),
      twitter: meta('meta[name="twitter:card"]'),
      jsonLd: [...document.head.querySelectorAll('script[type="application/ld+json"]')].map((s) =>
        JSON.parse(s.textContent ?? 'null'),
      ),
    };
  });

const types = (ld: { '@type': string }[]) => ld.map((x) => x['@type']);

test('home: brand title, indexed, Organization and WebSite search action', async ({ page }) => {
  await page.goto('/?utm_source=tg');
  await expect(page).toHaveTitle(`سفارش آنلاین غذا | ${BRAND.name}`);
  const h = await head(page);
  expect(h).toMatchObject({
    robots: 'index, follow',
    canonical: `${ORIGIN}/`,
    canonicals: 1,
    ogUrl: `${ORIGIN}/`,
  });
  expect(h.twitter).toBe('summary_large_image');
  expect(h.ogImage).toBe(`${ORIGIN}/og-image.png`);
  expect(types(h.jsonLd)).toEqual(['Organization', 'WebSite']);
});

test('a restaurant names itself and carries Restaurant and breadcrumb data', async ({ page }) => {
  await page.goto('/r/naghsh');
  await expect(page).toHaveTitle(`کباب‌سرای نقش‌جهان | ${BRAND.name}`);
  await expect.poll(async () => types((await head(page)).jsonLd)).toEqual(['BreadcrumbList', 'Restaurant']);
  const h = await head(page);
  expect(h.canonical).toBe(`${ORIGIN}/r/naghsh`);
  expect(h.robots).toBe('index, follow');
  expect(h.description).toContain('کباب‌سرای نقش‌جهان');
  const rest = h.jsonLd[1];
  expect(rest).toMatchObject({
    '@context': 'https://schema.org',
    name: 'کباب‌سرای نقش‌جهان',
    openingHours: 'Mo-Su 11:00-23:00',
  });
  expect(rest.address['@type']).toBe('PostalAddress');
  expect(rest.aggregateRating.reviewCount).toBeGreaterThan(0);
  expect(h.jsonLd[0].itemListElement.at(-1)).toMatchObject({
    name: 'کباب‌سرای نقش‌جهان',
    item: `${ORIGIN}/r/naghsh`,
  });
});

test('a food sheet names the food and its price; the canonical keeps only the food', async ({ page }) => {
  await page.goto('/r/naghsh?food=n1&fbclid=abc');
  await expect(page).toHaveTitle(`چلو کباب کوبیده از کباب‌سرای نقش‌جهان | ${BRAND.name}`);
  const h = await head(page);
  expect(h.canonical).toBe(`${ORIGIN}/r/naghsh?food=n1`);
  expect(h.description).toContain('تومان');
  expect(h.ogTitle).toBe(h.title);
});

test('a category of the list is its own page; a search in it is not indexed', async ({ page }) => {
  await page.goto('/restaurants?cat=iranian&sort=eta&utm_medium=x');
  await expect(page).toHaveTitle(/رستوران‌های ایرانی/);
  let h = await head(page);
  expect(h.canonical).toBe(`${ORIGIN}/restaurants?cat=iranian`);
  expect(h.description).toContain('ایرانی');

  await page.goto('/restaurants?q=کباب');
  await expect(page).toHaveTitle(`جست‌وجوی «کباب» | ${BRAND.name}`);
  h = await head(page);
  expect(h.robots).toBe('noindex, follow');
  expect(h.canonical).toBe(`${ORIGIN}/restaurants`);
});

test('the FAQ carries FAQPage data from its questions', async ({ page }) => {
  await page.goto('/faq');
  await expect.poll(async () => types((await head(page)).jsonLd)).toContain('FAQPage');
  const faq = (await head(page)).jsonLd.find((x) => x['@type'] === 'FAQPage');
  expect(faq.mainEntity.length).toBeGreaterThan(0);
  for (const q of faq.mainEntity) {
    expect(q['@type']).toBe('Question');
    expect(q.name).toBeTruthy();
    expect(q.acceptedAnswer.text).toBeTruthy();
  }
});

test('every public page has its own title and description', async ({ page }) => {
  const seen = new Map<string, string>();
  for (const path of [
    '/',
    '/restaurants',
    '/offers',
    '/apply',
    '/support',
    '/about',
    '/terms',
    '/privacy',
    '/cookies',
    '/socials',
    '/install',
    '/faq',
  ]) {
    await page.goto(path);
    await expect(page.getByRole('main')).toBeVisible();
    const h = await head(page);
    expect(h.robots, path).toBe('index, follow');
    expect(h.canonical, path).toBe(ORIGIN + path);
    expect(h.description, path).toBeTruthy();
    expect(seen.get(h.title), `${path} repeats a title`).toBeUndefined();
    seen.set(h.title, path);
    for (const ld of h.jsonLd) expect(ld['@context'], path).toBe('https://schema.org');
  }
});

test('private, transactional and unknown pages are not indexed and carry no structured data', async ({
  page,
}) => {
  for (const path of [
    '/cart',
    '/login',
    '/checkout',
    '/orders',
    '/account',
    '/setup',
    '/panel',
    '/search',
    '/no-such-page',
  ]) {
    await page.goto(path);
    await expect(page.getByRole('main')).toBeVisible();
    const h = await head(page);
    expect(h.robots, path).toBe('noindex, nofollow');
    expect(h.jsonLd, path).toEqual([]);
  }
  await page.goto('/no-such-page');
  await expect(page).toHaveTitle(`صفحه پیدا نشد | ${BRAND.name}`);
});
