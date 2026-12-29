import { readFileSync } from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import { beforeEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import * as D from './data';
import { customerSupport, resetMockDb } from './handlers';
import { TICKET_RATE } from '@/sharedMocks/support';

// KAN-260: the customer (and site) mock serves the delivery-method and support model (D-207..D-222).
// Responses of the new operations are checked against contract/dokoon-openapi.yaml with ajv.
const BASE = 'http://localhost/api/v1';
type Json = Record<string, unknown> & { code?: string };
const call = (method: string, p: string, body?: unknown, headers: Record<string, string> = {}) =>
  fetch(`${BASE}${p}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const json = async (res: Response) => (await res.json()) as Json;

const doc = parse(readFileSync(path.resolve(__dirname, '../../contract/dokoon-openapi.yaml'), 'utf8')) as {
  components: Record<string, unknown>;
};
const ajv = new Ajv2020({ strict: false, allErrors: true, validateFormats: false });
ajv.addSchema({ $id: 'doc', components: doc.components });
const matches = (schema: string, value: unknown) => {
  const v = ajv.compile({ $ref: `doc#/components/schemas/${schema}` });
  return v(value) ? [] : v.errors;
};

const HOME = {
  id: 'a1',
  title: 'خانه',
  fullText: 'شهرضا، خیابان امام',
  location: { lat: 32.0089, lng: 51.8668 },
  recipientName: 'امیر',
  recipientPhone: '09131234567',
};
const addAddress = async (location = HOME.location) =>
  (await json(await call('POST', '/addresses', { ...HOME, location }))).id as string;
const lines = (foodId: string) => [{ foodId, qty: 1 }];
const draft = (over: Record<string, unknown>) => ({
  lines: lines('n2'),
  restaurantId: 'naghsh',
  payMethod: 'cash',
  ...over,
});
const quote = async (over: Record<string, unknown>) =>
  json(await call('POST', '/checkout/quote', draft(over)));
let n = 0;
const order = (over: Record<string, unknown>) =>
  call('POST', '/orders', draft(over), { 'Idempotency-Key': `k-${++n}` });

beforeEach(() => {
  localStorage.clear();
  resetMockDb();
});

describe('restaurants and quotes: three methods (D-207)', () => {
  it('a legacy restaurant defaults to LOGHMECHI; own courier and «not chosen» are data', async () => {
    const r = async (id: string) => json(await call('GET', `/restaurants/${id}`));
    expect(await r('naghsh')).toMatchObject({
      deliveryProvider: 'LOGHMECHI',
      deliveryAvailable: true,
      pickupAvailable: true,
    });
    expect(await r('burger')).toMatchObject({ deliveryProvider: 'RESTAURANT', deliveryAvailable: true });
    expect(await r('cafe')).toMatchObject({
      deliveryProvider: null,
      deliveryAvailable: false,
      pickupAvailable: true,
    });
    expect(matches('Restaurant', await r('cafe'))).toEqual([]);
  });

  it('LOGHMECHI delivery: both options, the fee, a quoteId; matches the contract', async () => {
    const q = await quote({ addressId: await addAddress() });
    expect(matches('Quote', q)).toEqual([]);
    expect(q).toMatchObject({
      fulfillmentType: 'DELIVERY',
      deliveryProvider: 'LOGHMECHI',
      deliveryFee: 45000,
      pickup: null,
    });
    expect((q.fulfillmentOptions as Json[]).map((o) => [o.fulfillmentType, o.available])).toEqual([
      ['DELIVERY', true],
      ['PICKUP', true],
    ]);
    expect(q.quoteId).toEqual(expect.any(String));
  });

  it('PICKUP: no fee, the preparation estimate, the restaurant to collect from', async () => {
    const q = await quote({ fulfillmentType: 'PICKUP' });
    expect(q).toMatchObject({
      fulfillmentType: 'PICKUP',
      deliveryProvider: null,
      deliveryFee: 0,
      etaMin: 15,
      etaMax: 20,
    });
    expect(q.total).toBe(q.itemsTotal);
    expect(q.pickup).toMatchObject({
      address: expect.stringContaining('شهرضا'),
      restaurantPhone: '03100000001',
    });
  });

  it('RESTAURANT delivery: outside the own-courier radius DELIVERY is unavailable, PICKUP stays', async () => {
    const near = await quote({
      restaurantId: 'burger',
      lines: lines('b4'),
      payMethod: 'online',
      addressId: await addAddress(),
    });
    expect(near.deliveryProvider).toBe('RESTAURANT');
    expect((near.fulfillmentOptions as Json[])[0].available).toBe(true);
    const far = await addAddress({ lat: 32.04, lng: 51.89 });
    const q = await quote({
      restaurantId: 'burger',
      lines: lines('b4'),
      payMethod: 'online',
      addressId: far,
    });
    expect((q.fulfillmentOptions as Json[])[0]).toMatchObject({
      available: false,
      unavailableCode: 'OUT_OF_DELIVERY_RANGE',
      unavailableMessage: 'خارج از محدودهٔ ارسال این رستوران',
    });
    expect((q.fulfillmentOptions as Json[])[1].available).toBe(true);
    const res = await order({
      restaurantId: 'burger',
      lines: lines('b4'),
      payMethod: 'online',
      addressId: far,
    });
    expect(res.status).toBe(422);
    expect((await json(res)).code).toBe('OUT_OF_DELIVERY_RANGE');
  });

  it('a null provider offers pickup only (422 DELIVERY_UNAVAILABLE for delivery)', async () => {
    const q = await quote({ restaurantId: 'cafe', lines: lines('c1'), addressId: await addAddress() });
    expect((q.fulfillmentOptions as Json[])[0]).toMatchObject({
      available: false,
      unavailableCode: 'DELIVERY_UNAVAILABLE',
    });
    const res = await order({ restaurantId: 'cafe', lines: lines('c1'), addressId: await addAddress() });
    expect((await json(res)).code).toBe('DELIVERY_UNAVAILABLE');
  });
});

describe('POST /orders per method', () => {
  it('LOGHMECHI: six stages, courier only once on the way', async () => {
    localStorage.setItem('dk-mock-step-ms', '1000000');
    const res = await order({ addressId: await addAddress() });
    expect(res.status).toBe(201);
    const o = (await json(res)).order as Json;
    expect(o).toMatchObject({ fulfillmentType: 'DELIVERY', deliveryProvider: 'LOGHMECHI', pickup: null });
    const live = await json(await call('GET', `/orders/${o.id}`));
    expect(matches('Order', live)).toEqual([]);
    expect((live.stages as Json[]).map((s) => s.key)).toEqual(D.stageKeys('LOGHMECHI'));
    expect((live.stages as Json[])[3].label).toBe('آمادهٔ تحویل به پیک');
    expect(live).toMatchObject({ status: 'PLACED', courier: null });
    expect(Date.parse(live.urgentCallUntil as string)).toBeGreaterThan(Date.now());
  });

  it('RESTAURANT: five stages, never a courier, even when delivered', async () => {
    localStorage.setItem('dk-mock-step-ms', '1');
    const o = (
      await json(
        await order({
          restaurantId: 'burger',
          lines: lines('b4'),
          payMethod: 'online',
          addressId: await addAddress(),
        }),
      )
    ).order as Json;
    await call('GET', `/payments/callback/zibal?orderId=${o.id}&result=ok`);
    await new Promise((r) => setTimeout(r, 10));
    const live = await json(await call('GET', `/orders/${o.id}`));
    expect((live.stages as Json[]).map((s) => s.key)).toEqual(D.stageKeys('RESTAURANT'));
    expect(live).toMatchObject({ status: 'DELIVERED', courier: null, deliveryProvider: 'RESTAURANT' });
  });

  it('PICKUP: no address needed, name + phone required, fee 0, READY = «آمادهٔ تحویل»', async () => {
    const missing = await order({ fulfillmentType: 'PICKUP' });
    expect(missing.status).toBe(422);
    expect((await json(missing)).code).toBe('VALIDATION');
    const res = await order({
      fulfillmentType: 'PICKUP',
      recipient: { mode: 'self', name: 'امیر', phone: '09131234567' },
    });
    expect(res.status).toBe(201);
    const o = (await json(res)).order as Json;
    expect(o).toMatchObject({ fulfillmentType: 'PICKUP', deliveryProvider: null, totals: { fee: 0 } });
    expect(o.address).toBeUndefined();
    const live = await json(await call('GET', `/orders/${o.id}`));
    const stages = live.stages as Json[];
    expect(stages.map((s) => s.key)).toEqual(['PLACED', 'ACCEPTED', 'PREPARING', 'READY', 'DELIVERED']);
    expect(stages[3].label).toBe('آمادهٔ تحویل');
  });

  it('DELIVERY without an address is 422', async () => {
    expect((await json(await order({}))).code).toBe('VALIDATION');
  });

  it('a stale quote is 409 FULFILLMENT_CHANGED with the new quote; the new quoteId goes through', async () => {
    const addressId = await addAddress();
    const seen = await quote({ addressId });
    localStorage.setItem(
      'dk-mock-delivery',
      JSON.stringify({ naghsh: { deliveryProvider: 'RESTAURANT', fee: 30000 } }),
    );
    const stale = await order({ addressId, quoteId: seen.quoteId });
    expect(stale.status).toBe(409);
    const body = await json(stale);
    expect(body.code).toBe('FULFILLMENT_CHANGED');
    const fresh = (body.details as { quote: Json }).quote;
    expect(fresh).toMatchObject({ deliveryProvider: 'RESTAURANT', deliveryFee: 30000 });
    expect(fresh.quoteId).not.toBe(seen.quoteId);
    expect((await order({ addressId, quoteId: fresh.quoteId })).status).toBe(201);
  });

  it('cash off for the restaurant → 422 CASH_NOT_ALLOWED (no reason given)', async () => {
    localStorage.setItem('dk-mock-delivery', JSON.stringify({ naghsh: { allowCash: false } }));
    const res = await order({ addressId: await addAddress() });
    expect(res.status).toBe(422);
    expect(await json(res)).toMatchObject({
      code: 'CASH_NOT_ALLOWED',
      message: expect.not.stringContaining('بدهی'),
    });
  });

  it('reorder quotes the restaurant’s CURRENT method, not the old order’s', async () => {
    localStorage.setItem('dk-mock-delivery', JSON.stringify({ burger: { deliveryProvider: 'LOGHMECHI' } }));
    expect((await json(await call('GET', '/orders/o0/reorder'))).deliveryProvider).toBe('LOGHMECHI');
  });
});

describe('personal refund code (D-218)', () => {
  it('the refunded cash order carries the code; it is listed, applies once, then disappears', async () => {
    const o0 = await json(await call('GET', '/orders/o0'));
    expect(o0).toMatchObject({
      refundCode: { kind: 'personal_refund', amount: 45000 },
      totals: { refunded: 45000 },
    });
    expect(matches('Order', o0)).toEqual([]);
    const codes = async () => ((await (await call('GET', '/promos')).json()) as Json[]).map((p) => p.code);
    expect(await codes()).toContain('REFUND-7Q2K');
    const addressId = await addAddress();
    expect((await quote({ addressId, promoCode: 'REFUND-7Q2K' })).discount).toBe(45000);
    expect((await order({ addressId, promoCode: 'REFUND-7Q2K' })).status).toBe(201);
    expect(await codes()).not.toContain('REFUND-7Q2K');
    expect((await quote({ addressId, promoCode: 'REFUND-7Q2K' })).promo).toMatchObject({ status: 'err' });
  });
});

describe('support (D-212, D-220)', () => {
  it('SupportInfo: admin phone/hours + FAQs; null phone and hours pass through', async () => {
    const info = await json(await call('GET', '/support/info'));
    expect(matches('SupportInfo', info)).toEqual([]);
    expect(info).toMatchObject({
      phone: '03153000000',
      activeOrderGraceMinutes: 15,
      attachments: { maxCount: 3 },
    });
    expect(info.isOpenNow).toEqual(expect.any(Boolean));
    localStorage.setItem('dk-mock-support', JSON.stringify({ phone: null, workingHours: null }));
    expect(await json(await call('GET', '/support/info'))).toMatchObject({
      phone: null,
      workingHours: null,
      isOpenNow: null,
      nextOpenAt: null,
    });
  });

  it('activeOrder: the order the urgent-call card is for', async () => {
    localStorage.setItem('dk-mock-step-ms', '1000000');
    const o = (await json(await order({ addressId: await addAddress() }))).order as Json;
    expect(((await json(await call('GET', '/support/info'))).activeOrder as Json).id).toBe(o.id);
  });

  it('tickets: own list, thread with photos, refund code in the thread; someone else’s is 404', async () => {
    const page = await json(await call('GET', '/support/tickets'));
    expect(matches('SupportTicketPage', page)).toEqual([]);
    expect((page.items as Json[]).map((t) => t.id).sort()).toEqual(['tk-u1', 'tk-u2']);
    const t = await json(await call('GET', '/support/tickets/tk-u2'));
    expect(matches('SupportTicketDetail', t)).toEqual([]);
    expect(t).toMatchObject({ status: 'ANSWERED', refundCode: { code: 'REFUND-7Q2K' } });
    expect((await call('GET', '/support/tickets/tk-u-other')).status).toBe(404);
    const reasons = (await (await call('GET', '/support/reasons')).json()) as Json[];
    expect(reasons.every((r) => matches('TicketReason', r)?.length === 0)).toBe(true);
  });

  it('create from an order: priority by the server, photos, 404 for an order that is not mine', async () => {
    localStorage.setItem('dk-mock-step-ms', '1000000');
    const o = (await json(await order({ addressId: await addAddress() }))).order as Json;
    const created = await call(
      'POST',
      '/support/tickets',
      { reasonCode: 'late', orderId: o.id, text: 'هنوز نرسیده', attachmentIds: ['up7'] },
      { 'Idempotency-Key': 't1' },
    );
    expect(created.status).toBe(201);
    const t = await json(created);
    expect(matches('SupportTicketDetail', t)).toEqual([]);
    expect(t).toMatchObject({ priority: 'ACTIVE_ORDER', orderNumber: o.number, status: 'SUBMITTED' });
    expect(
      (await call('POST', '/support/tickets', { reasonCode: 'late', orderId: 'x', text: 'a' })).status,
    ).toBe(404);
    expect((await json(await call('POST', '/support/tickets', { reasonCode: 'late', text: 'a' }))).code).toBe(
      'REASON_INVALID',
    );
  });

  it('a reply after ANSWERED reopens the ticket (IN_REVIEW); 429 carries details.retryAfterSec', async () => {
    const reply = await json(await call('POST', '/support/tickets/tk-u2/messages', { text: 'ممنون' }));
    expect(reply.status).toBe('IN_REVIEW');
    customerSupport.answer('tk-u2', 'خواهش می‌کنیم');
    expect((await json(await call('GET', '/support/tickets'))).items).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'tk-u2', status: 'ANSWERED', unread: true })]),
    );
    for (let i = 1; i < TICKET_RATE.max; i++)
      expect((await call('POST', '/support/tickets/tk-u1/messages', { text: `پیام ${i}` })).status).toBe(201);
    const busy = await call('POST', '/support/tickets/tk-u1/messages', { text: 'باز هم' });
    expect(busy.status).toBe(429);
    expect(((await json(busy)).details as Json).retryAfterSec).toBeGreaterThan(0);
  });
});
