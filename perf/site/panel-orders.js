// k6 load: the site's restaurant panel (web cookie session) reads its order tabs and one order (KAN-176).
//   k6 run -e K6_BASE_URL=… -e K6_RESTAURANT_PHONE=… -e K6_OTP_CODE=… perf/site/panel-orders.js
import http from 'k6/http';
import { check, sleep } from 'k6';
import { ACCOUNTS, BASE_URL, as, login, siteOptions } from './lib/site.js';

export const options = siteOptions();

const TABS = ['new', 'prep', 'ready_or_way', 'history'];
let session = null;

export default function () {
  if (!session) session = login('/r', ACCOUNTS.restaurant);
  if (!session) return sleep(1);
  const rs = http.batch([
    ['GET', `${BASE_URL}/r/me`, null, as(session, '/r/me')],
    ...TABS.map((tab) => ['GET', `${BASE_URL}/r/orders?tab=${tab}`, null, as(session, '/r/orders')]),
  ]);
  check(rs, { 'panel 200': (all) => all.every((r) => r.status === 200) });
  const first = rs[1].status === 200 ? (rs[1].json('items') || [])[0] : undefined;
  if (first) {
    const one = http.get(`${BASE_URL}/r/orders/${first.id}`, as(session, '/r/orders/{id}'));
    check(one, { 'order 200': (r) => r.status === 200 });
  }
  sleep(2);
}
