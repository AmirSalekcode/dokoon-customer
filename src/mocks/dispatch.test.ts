import { readFileSync } from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import { resetMockDb } from './handlers';

// KAN-273 (DR-1): the customer mock serves Order.dispatch and POST /orders/{id}/no-courier-choice
// (D-245..D-247, notes 93/94). Responses are checked against contract/dokoon-openapi.yaml.
const BASE = 'http://localhost/api/v1';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>;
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
let n = 0;
const key = () => ({ 'Idempotency-Key': `k-${++n}` });
const STEP = 30_000;
let t0 = 0;
const at = (steps: number) => vi.setSystemTime(t0 + steps * STEP + 1);

/** A cash LOGHMECHI delivery order placed at t0. */
async function place(payMethod: 'cash' | 'online' = 'cash') {
  const addressId = (await json(await call('POST', '/addresses', HOME))).id as string;
  const res = await call(
    'POST',
    '/orders',
    {
      lines: [{ foodId: 'n2', qty: 1 }],
      restaurantId: 'naghsh',
      payMethod,
      addressId,
      fulfillmentType: 'DELIVERY',
    },
    key(),
  );
  return (await json(res)).order as Json;
}
const read = async (id: string) => json(await call('GET', `/orders/${id}`));

beforeEach(() => {
  localStorage.clear();
  resetMockDb();
  vi.useFakeTimers({ toFake: ['Date'] });
  t0 = Date.now();
});
afterEach(() => vi.useRealTimers());

describe('dispatch off (default)', () => {
  it('has no searching stage and dispatch is null', async () => {
    const o = await place();
    const live = await read(o.id);
    expect(live.dispatch).toBeNull();
    expect(live.stages.map((s: Json) => s.key)).not.toContain('FINDING_COURIER');
  });
});

describe('found mode', () => {
  it('SEARCHING at the searching stage, then FOUND', async () => {
    localStorage.setItem('dk-mock-dispatch', 'found');
    const o = await place();
    at(2);
    expect((await read(o.id)).dispatch).toBeNull();
    at(3);
    const s = await read(o.id);
    expect(s.dispatch).toMatchObject({ state: 'SEARCHING' });
    expect(s.stages.find((x: Json) => x.key === 'FINDING_COURIER')).toMatchObject({
      state: 'current',
      label: 'در حال پیدا کردن پیک',
    });
    expect(matches('Order', s)).toEqual([]);
    at(4);
    expect((await read(o.id)).dispatch).toMatchObject({ state: 'FOUND' });
  });
});

describe('not-found mode and the three choices', () => {
  const reachNotFound = async (pay: 'cash' | 'online' = 'cash') => {
    localStorage.setItem('dk-mock-dispatch', 'not-found');
    const o = await place(pay);
    if (pay === 'online') await call('GET', `/payments/callback/zibal?orderId=${o.id}&result=ok`);
    t0 = Date.now();
    at(9);
    return o;
  };

  it('SEARCHING first, then NOT_FOUND with options and the fee refund from the server', async () => {
    const o = await reachNotFound();
    const d = (await read(o.id)).dispatch;
    expect(d).toMatchObject({ state: 'NOT_FOUND', options: ['WAIT', 'PICKUP', 'CANCEL'] });
    expect(d.deliveryFeeRefund).toBe(o.totals.fee);
    expect(matches('OrderDispatch', d)).toEqual([]);
  });

  it('WAIT keeps searching and a courier is found one step later', async () => {
    const o = await reachNotFound();
    const res = await call('POST', `/orders/${o.id}/no-courier-choice`, { choice: 'WAIT' }, key());
    expect(res.status).toBe(200);
    expect((await json(res)).dispatch).toMatchObject({ state: 'SEARCHING' });
    vi.setSystemTime(Date.now() + STEP + 1);
    expect((await read(o.id)).dispatch).toMatchObject({ state: 'FOUND' });
  });

  it('PICKUP turns the order into PICKUP, drops the fee and fills the pickup info', async () => {
    const o = await reachNotFound('online');
    const res = await call('POST', `/orders/${o.id}/no-courier-choice`, { choice: 'PICKUP' }, key());
    const body = await json(res);
    expect(body).toMatchObject({ fulfillmentType: 'PICKUP', deliveryProvider: null, dispatch: null });
    expect(body.totals.fee).toBe(0);
    expect(body.totals.refunded).toBe(o.totals.fee);
    expect(body.totals.total).toBe(o.totals.total - o.totals.fee);
    expect(body.pickup.address).toBeTruthy();
    expect(matches('Order', body)).toEqual([]);
  });

  it('CANCEL cancels the order with a full refund (online)', async () => {
    const o = await reachNotFound('online');
    const body = await json(
      await call('POST', `/orders/${o.id}/no-courier-choice`, { choice: 'CANCEL' }, key()),
    );
    expect(body).toMatchObject({ status: 'CANCELED_BY_CUSTOMER', paymentStatus: 'refunded' });
    expect(body.totals.refunded).toBe(o.totals.total);
  });

  it('409 COURIER_FOUND when a courier accepted meanwhile; 409 INVALID_TRANSITION while still searching', async () => {
    localStorage.setItem('dk-mock-dispatch', 'found');
    const o = await place();
    at(3);
    const searching = await call('POST', `/orders/${o.id}/no-courier-choice`, { choice: 'WAIT' }, key());
    expect(searching.status).toBe(409);
    expect((await json(searching)).code).toBe('INVALID_TRANSITION');
    at(4);
    const found = await call('POST', `/orders/${o.id}/no-courier-choice`, { choice: 'PICKUP' }, key());
    expect(found.status).toBe(409);
    expect((await json(found)).code).toBe('COURIER_FOUND');
  });

  it('requires an Idempotency-Key and a valid choice', async () => {
    const o = await reachNotFound();
    expect((await call('POST', `/orders/${o.id}/no-courier-choice`, { choice: 'WAIT' })).status).toBe(400);
    expect((await call('POST', `/orders/${o.id}/no-courier-choice`, { choice: 'X' }, key())).status).toBe(
      422,
    );
  });
});
