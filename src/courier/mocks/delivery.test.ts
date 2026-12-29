import { beforeEach, describe, expect, it } from 'vitest';
import { server } from '@/mocks/node';
import * as D from './data';
import * as S from './db';
import { courierHandlers, resetCourierMockDb } from './handlers';

// KAN-260 / KAN-265: the courier API serves only DELIVERY + LOGHMECHI orders (server filter, D-208, note 65)
// and the courier's own support tickets (D-212).
const BASE = 'http://courier.test/v1';
const as = (phone: string) => (method: string, p: string, body?: unknown) =>
  fetch(`${BASE}${p}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer c-1-${phone}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const call = as(D.DEMO_PHONE);
type Json = Record<string, unknown>;
const json = async (res: Response) => (await res.json()) as Json;

beforeEach(() => {
  server.use(...courierHandlers);
  resetCourierMockDb();
  localStorage.clear();
});

describe('server filter: only DELIVERY + LOGHMECHI', () => {
  it('the server pool has own-courier and pickup orders, the offers never do', async () => {
    expect(D.serverOfferPool.some((s) => !D.courierVisible(s.method))).toBe(true);
    S.setOnline(true);
    for (let i = 0; i < 5; i++) S.addOffer();
    const offers = (await (await call('GET', '/c/offers')).json()) as Json[];
    expect(offers.length).toBe(8);
    for (const o of offers) {
      expect(o).toMatchObject({ fulfillmentType: 'DELIVERY', deliveryProvider: 'LOGHMECHI' });
      expect(D.HIDDEN_IDS).not.toContain(o.id);
    }
    expect((await call('POST', '/c/offers/of-own/accept')).status).toBe(404);
  });

  it('active order and history carry the method; hidden orders are never in the history', async () => {
    S.setOnline(true);
    await call('POST', '/c/offers/of2/accept');
    expect(await json(await call('GET', '/c/orders/active'))).toMatchObject({
      fulfillmentType: 'DELIVERY',
      deliveryProvider: 'LOGHMECHI',
    });
    const all: Json[] = [];
    let cursor: unknown;
    do {
      const page = await json(await call('GET', `/c/orders/history${cursor ? `?cursor=${cursor}` : ''}`));
      all.push(...(page.items as Json[]));
      cursor = page.nextCursor;
    } while (cursor);
    expect(all.length).toBe(45);
    expect(all.every((h) => h.fulfillmentType === 'DELIVERY' && h.deliveryProvider === 'LOGHMECHI')).toBe(true);
    expect(all.map((h) => h.id)).not.toContain('h-own');
    expect(all.map((h) => h.id)).not.toContain('h-pickup');
    expect(D.serverHistory().length).toBe(47);
  });
});

describe('courier support tickets', () => {
  it('a courier sees only their own tickets; another courier’s ticket is 404', async () => {
    expect(((await json(await call('GET', '/c/support/tickets'))).items as Json[]).map((t) => t.id)).toEqual([
      'tk-c1',
    ]);
    const other = as('09135550000');
    expect((await json(await other('GET', '/c/support/tickets'))).items).toEqual([]);
    expect((await other('GET', '/c/support/tickets/tk-c1')).status).toBe(404);
    expect((await call('GET', '/c/support/tickets/tk-c-other')).status).toBe(404);
    expect((await fetch(`${BASE}/c/support/tickets`)).status).toBe(401);
  });

  it('a ticket about the active order is ACTIVE_ORDER; about a past trip NORMAL; unknown order 404', async () => {
    S.setOnline(true);
    await call('POST', '/c/offers/of1/accept');
    const active = await json(
      await call('POST', '/c/support/tickets', { reasonCode: 'order', orderId: 'ord-of1', text: 'آدرس پیدا نمی‌شود' }),
    );
    expect(active).toMatchObject({ priority: 'ACTIVE_ORDER', orderNumber: '4821', requesterRole: 'COURIER' });
    const past = await json(await call('POST', '/c/support/tickets', { reasonCode: 'order', orderId: 'h2', text: 'x' }));
    expect(past.priority).toBe('NORMAL');
    expect((await call('POST', '/c/support/tickets', { reasonCode: 'order', orderId: 'h-own', text: 'x' })).status).toBe(
      404,
    );
  });

  it('settings: admin phone and hours, null when the admin has not set them', async () => {
    expect(await json(await call('GET', '/c/support/settings'))).toMatchObject({ phone: '03153000000' });
    localStorage.setItem('dkc-mock-support', JSON.stringify({ phone: null, workingHours: null }));
    expect(await json(await call('GET', '/c/support/settings'))).toMatchObject({
      phone: null,
      workingHours: null,
      isOpenNow: null,
    });
  });
});

describe('KAN-265: notifications and earnings carry only DELIVERY + LOGHMECHI', () => {
  it('every offer the demo stream can push is a LOGHMECHI delivery (the live "notifications")', () => {
    expect(D.extraSeeds.length).toBeGreaterThan(0);
    for (const seed of D.extraSeeds) {
      expect(seed.offer).toMatchObject({ fulfillmentType: 'DELIVERY', deliveryProvider: 'LOGHMECHI' });
      expect(seed.order).toMatchObject({ fulfillmentType: 'DELIVERY', deliveryProvider: 'LOGHMECHI' });
    }
    for (let i = 0; i < D.extraSeeds.length + 2; i++) {
      expect(S.addOffer()).toMatchObject({ fulfillmentType: 'DELIVERY', deliveryProvider: 'LOGHMECHI' });
    }
  });

  it('the order.updated payload (the active order) is the same LOGHMECHI delivery', async () => {
    S.setOnline(true);
    await call('POST', '/c/offers/of1/accept');
    const active = await json(await call('GET', '/c/orders/active'));
    expect(active).toMatchObject({ fulfillmentType: 'DELIVERY', deliveryProvider: 'LOGHMECHI' });
  });

  it('earnings are server aggregates: no order rows, so no hidden-method order can appear in them', async () => {
    for (const period of ['today', 'week', 'month']) {
      const e = await json(await call('GET', `/c/earnings?period=${period}`));
      expect(e).not.toHaveProperty('orders');
      expect(e).not.toHaveProperty('items');
      expect(e).not.toHaveProperty('fulfillmentType');
    }
  });
});

describe('KAN-265: urgent call window (D-222 grace) and admin FAQ', () => {
  it('the open active order has an open-ended urgentCallUntil', async () => {
    S.setOnline(true);
    await call('POST', '/c/offers/of1/accept');
    const active = await json(await call('GET', '/c/orders/active'));
    expect(Date.parse(active.urgentCallUntil as string)).toBeGreaterThan(Date.now() + 365 * 86_400_000);
  });

  it('delivery answers with urgentCallUntil = now + activeOrderGraceMinutes', async () => {
    S.setOnline(true);
    await call('POST', '/c/offers/of1/accept');
    const id = 'ord-of1';
    const order = S.db.active!;
    order.stage = 'handover';
    order.cash = false;
    const before = Date.now();
    const res = await json(await call('POST', `/c/orders/${id}/deliver`, {}));
    const until = Date.parse(res.urgentCallUntil as string);
    const grace = D.supportBase.activeOrderGraceMinutes * 60_000;
    expect(until).toBeGreaterThanOrEqual(before + grace);
    expect(until).toBeLessThanOrEqual(Date.now() + grace);
  });

  it('a grace of 0 closes the window at delivery; the grace follows the admin setting', async () => {
    localStorage.setItem('dkc-mock-support', JSON.stringify({ activeOrderGraceMinutes: 0 }));
    S.setOnline(true);
    await call('POST', '/c/offers/of1/accept');
    S.db.active!.stage = 'handover';
    S.db.active!.cash = false;
    const res = await json(await call('POST', '/c/orders/ord-of1/deliver', {}));
    expect(Date.parse(res.urgentCallUntil as string)).toBeLessThanOrEqual(Date.now());
  });

  it('GET /c/faq serves the admin FAQ (q + a); the cash answer states no settlement rule', async () => {
    const res = await call('GET', '/c/faq');
    expect(res.status).toBe(200);
    const faq = (await res.json()) as { q: string; a: string }[];
    expect(faq.length).toBeGreaterThan(2);
    expect(faq.every((f) => f.q && f.a)).toBe(true);
    const cash = faq.find((f) => f.q.includes('نقدی'))!;
    expect(cash.a).toContain('روزهای ۱۰، ۲۰ و ۳۰ هر ماه تسویه می‌شود');
    expect((await fetch(`${BASE}/c/faq`)).status).toBe(401);
  });
});
