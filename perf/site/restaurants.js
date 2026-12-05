// k6 load: home → restaurant list → one restaurant and its menu (KAN-176). Public, no session.
//   k6 run -e K6_BASE_URL=<staging API …/v1> perf/site/restaurants.js
import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE_URL, siteOptions } from './lib/site.js';

export const options = siteOptions();

const SORTS = ['recommended', 'rating', 'eta', 'fee', 'distance'];

export default function () {
  const home = http.get(`${BASE_URL}/home`, { tags: { name: '/home' } });
  check(home, { 'home 200': (r) => r.status === 200 });
  const sort = SORTS[Math.floor(Math.random() * SORTS.length)];
  const page = http.get(`${BASE_URL}/restaurants?sort=${sort}&limit=20`, { tags: { name: '/restaurants' } });
  const items = page.status === 200 ? page.json('items') || [] : [];
  check(page, { 'restaurants 200 with items': () => page.status === 200 && items.length > 0 });
  if (!items.length) return sleep(1);
  const id = items[Math.floor(Math.random() * items.length)].id;
  const [one, menu] = http.batch([
    ['GET', `${BASE_URL}/restaurants/${id}`, null, { tags: { name: '/restaurants/{id}' } }],
    ['GET', `${BASE_URL}/restaurants/${id}/menu`, null, { tags: { name: '/restaurants/{id}/menu' } }],
  ]);
  check(one, { 'restaurant 200': (r) => r.status === 200 });
  check(menu, { 'menu 200': (r) => r.status === 200 && Array.isArray(r.json()) });
  sleep(1);
}
