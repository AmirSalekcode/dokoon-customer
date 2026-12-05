// k6 load: signed-in customer opens a menu, gets a server quote and places a CASH order (KAN-176).
// Cash only: a load run never opens the payment gateway. Each VU signs in once (cookie session) and
// reuses it; every order carries a fresh Idempotency-Key and the CSRF header.
//   k6 run -e K6_BASE_URL=… -e K6_CUSTOMER_PHONE=… -e K6_OTP_CODE=… [-e K6_RESTAURANT_ID=… -e K6_FOOD_ID=… -e K6_ADDRESS_ID=…] perf/site/place-order.js
import http from 'k6/http';
import { check, fail, sleep } from 'k6';
import { BASE_URL, as, customerPhone, idempotencyKey, login, siteOptions } from './lib/site.js';

export const options = siteOptions();

/** Restaurant, food and address to order with: from env, else the first open restaurant / food / address. */
export function setup() {
  const session = login('', customerPhone());
  if (!session) fail('customer login failed');
  let restaurantId = __ENV.K6_RESTAURANT_ID;
  let foodId = __ENV.K6_FOOD_ID;
  let addressId = __ENV.K6_ADDRESS_ID;
  if (!restaurantId) {
    const page = http.get(`${BASE_URL}/restaurants?openNow=true&limit=20`, as(session, '/restaurants'));
    restaurantId = page.status === 200 ? (page.json('items') || [])[0]?.id : undefined;
  }
  if (restaurantId && !foodId) {
    const menu = http.get(
      `${BASE_URL}/restaurants/${restaurantId}/menu`,
      as(session, '/restaurants/{id}/menu'),
    );
    const foods = menu.status === 200 ? (menu.json() || []).flatMap((c) => c.foods || []) : [];
    foodId = foods.find((f) => f.available !== false)?.id;
  }
  if (!addressId) {
    const addrs = http.get(`${BASE_URL}/addresses`, as(session, '/addresses'));
    addressId = addrs.status === 200 ? (addrs.json() || []).find((a) => a.inZone !== false)?.id : undefined;
  }
  if (!restaurantId || !foodId || !addressId)
    fail(`no order target (restaurant ${restaurantId}, food ${foodId}, address ${addressId})`);
  return { restaurantId, foodId, addressId };
}

let session = null;

export default function (target) {
  if (!session) session = login('', customerPhone());
  if (!session) return sleep(1);
  const draft = {
    restaurantId: target.restaurantId,
    lines: [{ foodId: target.foodId, qty: 1 }],
    addressId: target.addressId,
    payMethod: 'cash',
  };
  const menu = http.get(
    `${BASE_URL}/restaurants/${target.restaurantId}/menu`,
    as(session, '/restaurants/{id}/menu'),
  );
  check(menu, { 'menu 200': (r) => r.status === 200 });
  const quote = http.post(
    `${BASE_URL}/checkout/quote`,
    JSON.stringify(draft),
    as(session, '/checkout/quote', true),
  );
  check(quote, { 'quote 200': (r) => r.status === 200 });
  const order = http.post(
    `${BASE_URL}/orders`,
    JSON.stringify(draft),
    as(session, '/orders', true, { 'Idempotency-Key': idempotencyKey() }),
  );
  check(order, { 'order 201': (r) => r.status === 201 && !!r.json('order.id') });
  sleep(1);
}
