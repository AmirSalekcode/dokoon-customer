// Drives whole orders against a LOCAL backend with its development seed (never a shared or real server):
//   node scripts/backend/flow.mjs [http://127.0.0.1:8090]
// Customer orders → restaurant prepares → courier (or the restaurant's own courier) delivers; plus the fleet.
const BASE = process.argv[2] ?? 'http://127.0.0.1:8090';
if (!['127.0.0.1', 'localhost'].includes(new URL(BASE).hostname)) throw new Error('local backend only');
const CODE = process.env.BACKEND_OTP ?? '1234';
/** Each seeded account gets a handful of codes per hour: pick another one (1–3) to run more often. */
const N = process.env.BACKEND_ACCOUNT ?? '1';
const ORIGIN = { c: 'https://courier.loghmechiapp.ir' };
let failed = 0;

async function call(who, method, path, body, expect = [200, 201, 204]) {
  // The backend issues cookies only over HTTPS; locally it trusts the Docker gateway's word for it.
  const headers = { 'X-Forwarded-Proto': 'https', ...who?.headers };
  if (body !== undefined || method !== 'GET') headers['Content-Type'] = 'application/json';
  if (method !== 'GET') headers['Idempotency-Key'] = crypto.randomUUID();
  if (who?.csrf && method !== 'GET') headers['X-CSRF-Token'] = who.csrf;
  const res = await fetch(`${BASE}/v1${path}`, {
    method,
    headers,
    body: body === undefined ? (method === 'GET' ? undefined : '{}') : JSON.stringify(body),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  const ok = expect.includes(res.status);
  if (!ok) failed += 1;
  console.log(
    `${ok ? '  ok ' : 'FAIL '} ${who?.name ?? 'guest'} ${method} ${path} → ${res.status}${ok ? '' : ` ${text.slice(0, 400)}`}`,
  );
  return { ok, status: res.status, data, res };
}

/** Customer, restaurant and fleet take a bearer token; the courier API answers with cookies only. */
async function signIn(name, area, phone) {
  const otp = area === '/c' ? '/c/auth/otp' : `${area}/auth/otp/request`;
  const verify = area === '/c' ? '/c/auth/verify' : `${area}/auth/otp/verify`;
  await call({ name }, 'POST', otp, { phone });
  const { data, res } = await call({ name }, 'POST', verify, {
    phone,
    code: CODE,
    deviceId: crypto.randomUUID(),
  });
  if (res.status === 429)
    throw new Error('Sign-in is rate limited (by design): wait two minutes and run again.');
  if (area !== '/c') return { name, headers: { Authorization: `Bearer ${data?.accessToken}` }, data };
  const cookies = res.headers.getSetCookie().map((c) => c.split(';')[0]);
  const csrf = cookies.find((c) => c.startsWith('lc_csrf='))?.slice(8);
  return {
    name,
    data,
    csrf: csrf && decodeURIComponent(csrf),
    headers: { Cookie: cookies.join('; '), Origin: ORIGIN.c },
  };
}

async function order(
  customer,
  restaurant,
  addressId,
  deliveryProvider,
  { rescue = false, reject = false } = {},
) {
  console.log(
    `\n# order, delivery by ${deliveryProvider}${rescue ? ', rescued by a platform courier' : ''}${reject ? ', rejected' : ''}`,
  );
  const settings = (await call(restaurant, 'GET', '/r/settings')).data;
  await call(restaurant, 'PUT', '/r/settings', {
    allowCash: true,
    allowExtras: settings.allowExtras,
    etaMin: 30,
    etaMax: 45,
    deliveryProvider,
    fallbackToLoghmechi: false,
    ownCourierFee: 20000,
    ownCourierRadiusKm: 5,
  });
  const { items } = (await call(null, 'GET', '/restaurants')).data;
  const place = items.find((r) => r.name === restaurant.place) ?? items[0];
  const food = (await call(null, 'GET', `/restaurants/${place.id}/menu`)).data
    .flatMap((c) => c.foods)
    .find((f) => f.available);
  const optionIds = (food.optionGroups ?? [])
    .filter((g) => (g.min ?? 0) > 0 || g.required)
    .map((g) => g.options[0].id);
  const basket = {
    restaurantId: place.id,
    addressId,
    payMethod: 'cash',
    fulfillmentType: 'DELIVERY',
    lines: [{ foodId: food.id, qty: 2, optionIds }],
  };
  const quote = await call(customer, 'POST', '/checkout/quote', basket);
  const placed = await call(customer, 'POST', '/orders', { ...basket, quoteId: quote.data?.quoteId });
  const id = placed.data?.order?.id;
  if (!id) return;
  console.log('     totals', JSON.stringify(placed.data.order.totals));
  await call(restaurant, 'GET', `/r/orders/${id}`);
  if (reject) {
    const reasons = (await call(restaurant, 'GET', '/r/reject-reasons')).data;
    const reason = reasons.find((r) => r.appliesTo.includes('DELIVERY'));
    await call(restaurant, 'POST', `/r/orders/${id}/reject`, { reasonId: 'no-such-reason' }, [400, 422]);
    await call(restaurant, 'POST', `/r/orders/${id}/reject`, { reasonId: reason?.id });
    const { status } = (await call(customer, 'GET', `/orders/${id}`)).data;
    if (status !== 'REJECTED') failed += 1;
    return void console.log(
      `     ${reasons.length} reasons, used «${reason?.label}», final status: ${status}`,
    );
  }
  await call(restaurant, 'POST', `/r/orders/${id}/accept`, { prepMinutes: 20 });
  if (rescue) {
    const path = `/r/orders/${id}/loghmechi-courier`;
    const quoteId = (await call(restaurant, 'POST', `${path}/quote`)).data?.quoteId;
    await call(restaurant, 'POST', path, { quoteId, acknowledged: true });
  }
  if (deliveryProvider === 'LOGHMECHI' || rescue) {
    await call(courier, 'PUT', '/c/status', { online: true });
    await call(courier, 'POST', '/c/location', { ...HERE, at: new Date().toISOString() });
    // The search starts shortly before the food is due, or at once when it is ready.
    await call(restaurant, 'POST', `/r/orders/${id}/ready`);
    let offer;
    for (let i = 0; i < 10 && !offer; i++) {
      offer = (await call(courier, 'GET', '/c/offers')).data?.[0];
      if (!offer) await new Promise((r) => setTimeout(r, 2000));
    }
    if (!offer) return void ((failed += 1), console.log('FAIL  no offer reached the courier'));
    console.log('     offer', JSON.stringify(offer));
    const active = (await call(courier, 'POST', `/c/offers/${offer.id}/accept`)).data;
    const checkedItems = (active?.items ?? []).map((i) => i.id);
    for (const stage of ['pickup', 'toCust', 'handover'])
      await call(courier, 'POST', `/c/orders/${active?.id}/stage`, { stage, checkedItems });
    await call(courier, 'POST', `/c/orders/${active?.id}/deliver`, {
      cashCollected: placed.data.order.totals.total,
    });
  } else {
    await call(restaurant, 'POST', `/r/orders/${id}/ship`);
    await call(restaurant, 'POST', `/r/orders/${id}/delivered`, {
      cashCollected: placed.data.order.totals.total,
    });
  }
  // The courier's steps reach the order through the backend's outbox, a moment later.
  let final;
  for (let i = 0; i < 5 && final?.status !== 'DELIVERED'; i++) {
    if (i) await new Promise((r) => setTimeout(r, 1000));
    final = (await call(customer, 'GET', `/orders/${id}`)).data;
  }
  if (final?.status !== 'DELIVERED') failed += 1;
  console.log(`     final status: ${final?.status}, payment: ${final?.paymentStatus}`);
}

const customer = await signIn('customer', '', `0911000000${N}`);
const restaurant = { ...(await signIn('restaurant', '/r', `0912000000${N}`)) };
const courier = await signIn('courier', '/c', '09130000001');
const fleet = await signIn('fleet', '/f', '09140000001');

console.log('\n# setup');
const me = (await call(restaurant, 'GET', '/r/me')).data;
restaurant.place = me?.name;
await call(
  restaurant,
  'PUT',
  '/r/hours',
  Array.from({ length: 7 }, (_, day) => ({ day, open: true, from: '00:00', to: '23:59' })),
);
// Orders left over from an earlier, interrupted run would reach the courier first.
for (const o of (await call(restaurant, 'GET', '/r/orders?tab=prep')).data?.items ?? []) {
  const reasonId = (await call(restaurant, 'GET', '/r/reject-reasons')).data?.find(
    (r) => !r.appliesTo || r.appliesTo.includes(o.fulfillmentType ?? 'DELIVERY'),
  )?.id;
  if (reasonId && o.status === 'new')
    await call(restaurant, 'POST', `/r/orders/${o.id}/reject`, { reasonId });
  if (reasonId && o.status === 'prep')
    await call(restaurant, 'POST', `/r/orders/${o.id}/cancel`, { reasonId });
}
const addresses = (await call(customer, 'GET', '/addresses')).data?.items ?? [];
const detail = (
  await call(
    null,
    'GET',
    `/restaurants/${(await call(null, 'GET', '/restaurants')).data.items.find((r) => r.name === me?.name)?.id}`,
  )
).data;
const HERE = detail?.location ?? { lat: 35.7, lng: 51.4 };
const address =
  addresses.find((a) => a.inZone) ??
  (
    await call(customer, 'POST', '/addresses', {
      title: 'Home',
      fullText: 'Test street 1',
      plaque: '1',
      unit: '1',
      location: { lat: HERE.lat + 0.002, lng: HERE.lng },
      recipientName: 'Test',
      recipientPhone: '09110000001',
    })
  ).data;

await order(customer, restaurant, address?.id, 'RESTAURANT');
await order(customer, restaurant, address?.id, 'LOGHMECHI');
await order(customer, restaurant, address?.id, 'RESTAURANT', { rescue: true });
await order(customer, restaurant, address?.id, 'RESTAURANT', { reject: true });

console.log('\n# money');
console.log('     debt', JSON.stringify((await call(restaurant, 'GET', '/r/debt')).data));
await call(restaurant, 'GET', '/r/faq');
await call(courier, 'GET', '/c/faq');

console.log('\n# fleet');
console.log('    ', JSON.stringify((await call(fleet, 'GET', '/f/me')).data));
const phone = `0919${String(Date.now()).slice(-7)}`;
const driver = (
  await call(fleet, 'POST', '/f/drivers', { name: 'Test Driver', phone, vehicleType: 'motorcycle' })
).data;
await call(fleet, 'GET', '/f/drivers');
const asDriver = await signIn('driver', '/c', phone);
console.log('     driver', JSON.stringify(asDriver.data));
await call(asDriver, 'PUT', '/c/status', { online: true });
await call(asDriver, 'PUT', '/c/status', { online: false });
await call(fleet, 'PATCH', `/f/drivers/${driver?.id}`, { active: false });

console.log(failed ? `\n${failed} step(s) failed` : '\nall steps passed');
process.exitCode = failed ? 1 : 0;
