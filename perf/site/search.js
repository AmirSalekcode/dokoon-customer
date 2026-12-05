// k6 load: site search (KAN-176). Public endpoints, no session. See perf/site/lib/site.js for env.
//   k6 run -e K6_BASE_URL=<staging API …/v1> perf/site/search.js
import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE_URL, siteOptions } from './lib/site.js';

export const options = siteOptions();

const TERMS = (__ENV.K6_SEARCH_TERMS || 'کباب,پیتزا,برگر,جوجه,سالاد,قهوه').split(',');

export default function () {
  const sugg = http.get(`${BASE_URL}/search/suggestions`, { tags: { name: '/search/suggestions' } });
  check(sugg, { 'suggestions 200': (r) => r.status === 200 });
  const q = TERMS[Math.floor(Math.random() * TERMS.length)];
  const res = http.get(`${BASE_URL}/search?q=${encodeURIComponent(q)}`, { tags: { name: '/search' } });
  check(res, {
    'search 200': (r) => r.status === 200,
    'search has restaurants and foods': (r) =>
      r.status === 200 && Array.isArray(r.json('restaurants')) && Array.isArray(r.json('foods')),
  });
  sleep(1);
}
