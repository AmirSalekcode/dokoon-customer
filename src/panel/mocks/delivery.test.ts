import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { FINANCE_EXAMPLES } from '@/sharedMocks/finance';
import { server } from '@/mocks/node';
import { TICKET_RATE } from '@/sharedMocks/support';
import { db } from './db';
import { panelHandlers, panelSupport, resetPanelMockDb } from './handlers';

// KAN-260: the restaurant mock serves the delivery / commission / support model of KAN-249 (D-207..D-222).
const BASE = 'http://panel.test/v1';
const call = (method: string, p: string, body?: unknown, headers: Record<string, string> = {}) =>
  fetch(`${BASE}${p}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer mock', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
type Json = Record<string, unknown> & { code?: string };
const json = async (res: Response) => (await res.json()) as Json;
const order = async (id: string) => json(await call('GET', `/r/orders/${id}`));
const act = (id: string, action: string, body?: unknown) => call('POST', `/r/orders/${id}/${action}`, body);

beforeEach(() => {
  server.use(...panelHandlers);
  localStorage.clear();
  resetPanelMockDb();
});

describe('three delivery methods: transitions and allowedActions (D-208)', () => {
  it('LOGHMECHI: accept → ready → handover; delivered is 409 INVALID_TRANSITION', async () => {
    expect(await order('o1')).toMatchObject({
      fulfillmentType: 'DELIVERY',
      deliveryProvider: 'LOGHMECHI',
      allowedActions: ['accept', 'reject'],
    });
    await act('o1', 'accept', { prepMinutes: 20 });
    expect((await order('o1')).allowedActions).toEqual(['ready', 'extend', 'reject']);
    const early = await act('o1', 'delivered');
    expect(early.status).toBe(409);
    expect((await json(early)).code).toBe('INVALID_TRANSITION');
    expect(await json(await act('o1', 'ready'))).toMatchObject({
      status: 'ready',
      allowedActions: ['handover', 'call_courier'],
    });
    expect((await act('o1', 'delivered')).status).toBe(409);
    expect((await json(await act('o1', 'handover'))).status).toBe('way');
  });

  it('RESTAURANT (own courier): prep → ready → handover → delivered', async () => {
    expect(await order('o8')).toMatchObject({
      deliveryProvider: 'RESTAURANT',
      courier: null,
      allowedActions: ['ready', 'extend', 'reject', 'request_loghmechi_courier', 'call_customer'],
    });
    expect((await act('o8', 'handover')).status).toBe(409);
    expect(await json(await act('o8', 'ready'))).toMatchObject({ status: 'ready' });
    expect((await act('o8', 'delivered')).status).toBe(409);
    expect(await json(await act('o8', 'handover'))).toMatchObject({
      status: 'way',
      allowedActions: ['deliver', 'call_customer'],
    });
    expect(await json(await act('o8', 'delivered'))).toMatchObject({ status: 'done', allowedActions: [] });
  });

  it('PICKUP: accept → ready → handover → done; delivered is 409; no courier, no delivery fee', async () => {
    expect(await order('o10')).toMatchObject({
      fulfillmentType: 'PICKUP',
      deliveryProvider: null,
      deliveryFee: 0,
      courier: null,
    });
    await act('o10', 'accept', { prepMinutes: 15 });
    expect((await act('o10', 'handover')).status).toBe(409);
    expect(await json(await act('o10', 'ready'))).toMatchObject({
      status: 'ready',
      allowedActions: ['handover'],
    });
    expect((await act('o10', 'delivered')).status).toBe(409);
    expect((await json(await act('o10', 'handover'))).status).toBe('done');
  });

  it('a repeated Idempotency-Key returns the first result instead of a second transition', async () => {
    const key = { 'Idempotency-Key': 'k-1' };
    const first = await call('POST', '/r/orders/o8/ready', undefined, key);
    expect((await json(first)).status).toBe('ready');
    const again = await call('POST', '/r/orders/o8/ready', undefined, key);
    expect(again.status).toBe(200);
    expect((await json(again)).status).toBe('ready');
  });

  it('reject reasons carry appliesTo; «آدرس خارج از محدوده» on a PICKUP order is 422', async () => {
    const reasons = (await (await call('GET', '/r/reject-reasons')).json()) as {
      id: string;
      appliesTo: string[];
    }[];
    expect(reasons.find((r) => r.id === 'r4')?.appliesTo).toEqual(['DELIVERY']);
    const res = await act('o10', 'reject', { reasonId: 'r4' });
    expect(res.status).toBe(422);
    expect((await json(res)).code).toBe('REASON_INVALID');
    expect((await act('o10', 'reject', { reasonId: 'r1' })).status).toBe(200);
  });

  it('orders filter by fulfillmentType', async () => {
    const page = await json(await call('GET', '/r/orders?tab=history&fulfillmentType=PICKUP'));
    const items = page.items as { fulfillmentType: string }[];
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((o) => o.fulfillmentType === 'PICKUP')).toBe(true);
  });
});

describe('urgentCallUntil on restaurant orders (KAN-271)', () => {
  it('open order = far future, delivered = end + activeOrderGraceMinutes, old history = null', async () => {
    expect((await order('o1')).urgentCallUntil).toBe('9999-12-31T23:59:59.000Z');
    const start = Date.now();
    await act('o8', 'ready');
    await act('o8', 'handover');
    await act('o8', 'delivered');
    const until = Date.parse(String((await order('o8')).urgentCallUntil));
    expect(until - start).toBeGreaterThanOrEqual(15 * 60_000 - 1000);
    expect(until - start).toBeLessThan(15 * 60_000 + 10_000);
    expect((await order('h1')).urgentCallUntil).toBeNull();
  });

  it('the deprecated POST /r/support/messages is gone from the contract', () => {
    expect(readFileSync(path.resolve('restaurant/dokoon-restaurant-openapi.yaml'), 'utf8')).not.toMatch(
      /^ {2}\/r\/support\/messages:/m,
    );
  });
});

describe('customer phone (D-211)', () => {
  it('full only for an own-courier order from acceptance until done; masked again after', async () => {
    const o8 = await order('o8');
    expect(o8.recipient).toMatchObject({ phone: '09131234410', phoneFull: true });
    expect((o8.recipient as Json).address).toContain('طالقانی');
    await act('o8', 'ready');
    await act('o8', 'handover');
    await act('o8', 'delivered');
    const done = await order('o8');
    expect(done.recipient).toMatchObject({ phoneFull: false, address: null });
    expect((done.recipient as Json).phone).toMatch(/•/);
    expect(done.allowedActions).not.toContain('call_customer');
  });

  it('masked for LOGHMECHI and PICKUP orders and for a new own-courier order', async () => {
    for (const id of ['o1', 'o4', 'o10', 'o11']) {
      const r = (await order(id)).recipient as Json;
      expect(r.phoneFull).toBe(false);
      expect(r.phone).toMatch(/•/);
    }
  });
});

describe('finance: server numbers from contract/finance-examples.json (D-209, D-210)', () => {
  it('every fixture row is an order whose finance is that row', async () => {
    for (const [i, row] of FINANCE_EXAMPLES.entries()) {
      const o = await order(`f${i + 1}`);
      expect(o.finance).toMatchObject({
        grossTotal: row.grossTotal,
        commission: row.commission,
        commissionRate: row.commissionRate,
        loghmechiCourierFee: row.loghmechiCourierFee,
        restaurantShare: row.restaurantShare,
        cashReceivedByRestaurant: row.cashReceivedByRestaurant,
        restaurantDue: row.restaurantDue,
      });
      expect(o).toMatchObject({ grossTotal: row.grossTotal, deliveryFee: row.deliveryFee });
    }
  });

  it('the open settlement adds up its fixture orders (no rate applied by the mock)', async () => {
    const s1 = await json(await call('GET', '/r/settlements/s1'));
    const sum = (k: 'grossTotal' | 'commission' | 'restaurantDue' | 'loghmechiCourierFee') =>
      FINANCE_EXAMPLES.reduce((a, r) => a + r[k], 0);
    expect(s1).toMatchObject({
      grossTotal: sum('grossTotal'),
      commissionAmount: sum('commission'),
      loghmechiCourierFees: sum('loghmechiCourierFee'),
      net: sum('restaurantDue'),
      netKind: 'due',
      netPayable: sum('restaurantDue'),
    });
  });

  it('src/panel/mocks/data.ts no longer computes the 12% commission', () => {
    const src = readFileSync(path.resolve(__dirname, 'data.ts'), 'utf8');
    expect(src).not.toMatch(/commissionPercent\s*=\s*12/);
    expect(src).not.toMatch(/\*\s*commissionPercent|commissionPercent\)\s*\/\s*100/);
  });
});

describe('debt (D-210, D-219)', () => {
  it('starts with this week’s own cash; a cash own-courier delivery adds its commission once', async () => {
    const before = await json(await call('GET', '/r/debt'));
    expect(before).toMatchObject({ outstanding: 126000, cap: 3_000_000, level: 'ok', cashDisabled: false });
    await act('o8', 'ready');
    await act('o8', 'handover');
    await act('o8', 'delivered');
    await act('o8', 'delivered');
    expect((await json(await call('GET', '/r/debt'))).outstanding).toBe(126000 + 66000);
  });

  it('payment: 422 above the balance, 200 lowers it, 409 NO_DEBT once paid; a repeated key replays', async () => {
    const pay = (amount: number, key?: string) =>
      call('POST', '/r/debt/payment', { amount }, key ? { 'Idempotency-Key': key } : {});
    expect((await json(await pay(999_999))).code).toBe('AMOUNT_INVALID');
    const first = await json(await pay(126000, 'p1'));
    expect(first.redirectUrl).toMatch(/^mock-gateway:/);
    expect((await json(await pay(126000, 'p1'))).redirectUrl).toBe(first.redirectUrl);
    expect((await json(await call('GET', '/r/debt'))).outstanding).toBe(0);
    const none = await pay(1);
    expect(none.status).toBe(409);
    expect((await json(none)).code).toBe('NO_DEBT');
  });

  it('at the cap cash turns off for new orders with reason DEBT_CAP; warning at 80%', async () => {
    localStorage.setItem('dk-mock-debt', '2500000');
    resetPanelMockDb();
    expect((await json(await call('GET', '/r/debt'))).level).toBe('warn');
    localStorage.setItem('dk-mock-debt', '3000000');
    resetPanelMockDb();
    expect(await json(await call('GET', '/r/debt'))).toMatchObject({
      level: 'capped',
      cashDisabled: true,
      cashDisabledReason: 'DEBT_CAP',
    });
    expect(await json(await call('GET', '/r/settings'))).toMatchObject({
      allowCash: true,
      cashEnabled: false,
      cashDisabledReason: 'DEBT_CAP',
    });
  });
});

describe('delivery settings (D-207, D-214)', () => {
  const put = (s: Record<string, unknown>) =>
    call('PUT', '/r/settings', { allowCash: true, etaMin: 30, etaMax: 45, ...s });

  it('a legacy restaurant is LOGHMECHI with admin limits and the read-only commission', async () => {
    expect(await json(await call('GET', '/r/settings'))).toMatchObject({
      deliveryProvider: 'LOGHMECHI',
      ownCourierLimits: { maxFee: 100000, maxRadiusKm: 10 },
      commissionPercent: 12,
      cashEnabled: true,
    });
  });

  it('RESTAURANT needs fee and radius within the limits (422 with fields)', async () => {
    const missing = await put({ deliveryProvider: 'RESTAURANT' });
    expect(missing.status).toBe(422);
    expect(Object.keys((await json(missing)).fields as Json)).toEqual([
      'ownCourierFee',
      'ownCourierRadiusKm',
    ]);
    const above = await put({
      deliveryProvider: 'RESTAURANT',
      ownCourierFee: 200000,
      ownCourierRadiusKm: 12,
    });
    expect(above.status).toBe(422);
    expect(
      (await put({ deliveryProvider: 'RESTAURANT', ownCourierFee: 30000, ownCourierRadiusKm: 4 })).status,
    ).toBe(200);
    expect(await json(await call('GET', '/r/settings'))).toMatchObject({
      deliveryProvider: 'RESTAURANT',
      ownCourierFee: 30000,
      ownCourierRadiusKm: 4,
    });
  });

  it('cannot go back to «not chosen»; read-only fields in the body are ignored; old orders keep their method', async () => {
    expect((await put({ deliveryProvider: null })).status).toBe(422);
    await put({ deliveryProvider: 'LOGHMECHI', commissionPercent: 1, cashEnabled: false });
    expect(await json(await call('GET', '/r/settings'))).toMatchObject({
      commissionPercent: 12,
      cashEnabled: true,
    });
    expect((await order('o8')).deliveryProvider).toBe('RESTAURANT');
  });

  it('registration: RESTAURANT without fee/radius is 422', async () => {
    const res = await call('POST', '/r/registration', {
      name: 'کبابی تازه',
      address: 'شهرضا، خیابان امام',
      lat: 32,
      lng: 51.86,
      sheba: 'IR062960000000100324200001',
      deliveryProvider: 'RESTAURANT',
    });
    expect(res.status).toBe(422);
  });

  it('registration: a missing deliveryProvider is 422 with its field (KAN-261)', async () => {
    const res = await call('POST', '/r/registration', {
      name: 'کبابی تازه',
      address: 'شهرضا، خیابان امام',
      lat: 32,
      lng: 51.86,
      sheba: 'IR062960000000100324200001',
    });
    expect(res.status).toBe(422);
    expect(((await json(res)).fields as Json).deliveryProvider).toBe('روش ارسال را انتخاب کنید');
  });
});

describe('support tickets (D-212, D-220)', () => {
  const create = (body: Record<string, unknown>, headers: Record<string, string> = {}) =>
    call('POST', '/r/support/tickets', { reasonCode: 'other', text: 'یک سؤال', ...body }, headers);

  it('lists only this restaurant’s tickets; another restaurant’s ticket is 404', async () => {
    const items = (await json(await call('GET', '/r/support/tickets'))).items as Json[];
    expect(items.map((t) => t.id)).toEqual(['tk-r1']);
    expect(items[0]).not.toHaveProperty('messages');
    expect((await call('GET', '/r/support/tickets/tk-r-other')).status).toBe(404);
    expect((await call('POST', '/r/support/tickets/tk-r-other/messages', { text: 'x' })).status).toBe(404);
  });

  it('server priority: an active order is ACTIVE_ORDER, a finished one NORMAL; a foreign order is 404', async () => {
    expect((await json(await create({ reasonCode: 'order', orderId: 'o1' }))).priority).toBe('ACTIVE_ORDER');
    expect(await json(await create({ reasonCode: 'order', orderId: 'h1' }))).toMatchObject({
      priority: 'NORMAL',
      orderNumber: '1241',
      status: 'SUBMITTED',
    });
    const foreign = await create({ reasonCode: 'order', orderId: 'nope' });
    expect(foreign.status).toBe(404);
    expect((await json(foreign)).code).toBe('ORDER_NOT_FOUND');
  });

  it('422 for a bad reason, an order reason without order, empty text or too many photos', async () => {
    expect((await json(await create({ reasonCode: 'nope' }))).code).toBe('REASON_INVALID');
    expect((await json(await create({ reasonCode: 'order' }))).code).toBe('REASON_INVALID');
    expect((await json(await create({ text: '   ' }))).code).toBe('VALIDATION');
    expect((await json(await create({ attachmentIds: ['up1', 'up2', 'up3', 'up4'] }))).code).toBe(
      'ATTACHMENT_INVALID',
    );
    expect((await json(await create({ attachmentIds: ['someone-elses'] }))).code).toBe('ATTACHMENT_INVALID');
    const ok = await json(await create({ attachmentIds: ['up1', 'up2'] }));
    expect(((ok.messages as Json[])[0].attachments as Json[]).map((a) => a.id)).toEqual(['up1', 'up2']);
  });

  it('a message after ANSWERED moves the ticket back to IN_REVIEW; opening clears unread', async () => {
    const t = await json(await call('GET', '/r/support/tickets/tk-r1'));
    expect(t.status).toBe('ANSWERED');
    expect(((await json(await call('GET', '/r/support/tickets'))).items as Json[])[0].unread).toBe(false);
    const after = await json(
      await call('POST', '/r/support/tickets/tk-r1/messages', { text: 'باز هم دیر شد' }),
    );
    expect(after.status).toBe('IN_REVIEW');
    expect((after.messages as Json[]).at(-1)).toMatchObject({ author: 'me', text: 'باز هم دیر شد' });
    panelSupport.answer('tk-r1', 'دوباره پیگیری شد');
    expect(await json(await call('GET', '/r/support/tickets/tk-r1'))).toMatchObject({ status: 'ANSWERED' });
  });

  it('Idempotency-Key replays the created ticket; too many writes are 429 with retryAfterSec', async () => {
    const key = { 'Idempotency-Key': 'same' };
    const a = await json(await create({}, key));
    const b = await json(await create({}, key));
    expect(b.id).toBe(a.id);
    for (let i = 1; i < TICKET_RATE.max; i++) expect((await create({})).status).toBe(201);
    const busy = await create({});
    expect(busy.status).toBe(429);
    expect((await json(busy)).retryAfterSec).toBeGreaterThan(0);
  });

  it('support settings come from admin data; null phone/hours pass through (no client fallback)', async () => {
    expect(await json(await call('GET', '/r/support/settings'))).toMatchObject({
      phone: '03153000000',
      restaurantPriorityPhone: '03153000001',
      activeOrderGraceMinutes: 15,
      attachments: { maxCount: 3 },
    });
    localStorage.setItem(
      'dk-mock-support',
      JSON.stringify({ phone: null, restaurantPriorityPhone: null, workingHours: null }),
    );
    expect(await json(await call('GET', '/r/support/settings'))).toMatchObject({
      phone: null,
      restaurantPriorityPhone: null,
      workingHours: null,
      isOpenNow: null,
      nextOpenAt: null,
    });
  });

  it('FAQ is served data', async () => {
    const faq = (await (await call('GET', '/r/faq')).json()) as { q: string; a: string }[];
    expect(faq.length).toBeGreaterThan(0);
    expect(db.orders.length).toBeGreaterThan(0);
  });
});
