import { readFileSync } from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import { beforeEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { server } from '@/mocks/node';
import { panelHandlers, resetPanelMockDb } from './handlers';

// KAN-273 (DR-1): restaurant mock for D-248 (own courier unavailable today), D-249 (rescue), D-250 (terms).
const BASE = 'http://panel.test/v1';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>;
const call = (method: string, p: string, body?: unknown) =>
  fetch(`${BASE}${p}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer mock' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const json = async (res: Response) => (await res.json()) as Json;
const doc = parse(
  readFileSync(path.resolve(__dirname, '../../../restaurant/dokoon-restaurant-openapi.yaml'), 'utf8'),
) as { components: Record<string, unknown> };
const ajv = new Ajv2020({ strict: false, allErrors: true, validateFormats: false });
ajv.addSchema({ $id: 'doc', components: doc.components });
const matches = (schema: string, value: unknown) => {
  const v = ajv.compile({ $ref: `doc#/components/schemas/${schema}` });
  return v(value) ? [] : v.errors;
};

beforeEach(() => {
  server.use(...panelHandlers);
  localStorage.clear();
  resetPanelMockDb();
});

describe('own courier unavailable today (D-248)', () => {
  it('409 for a Dokoon-courier restaurant; for an own-courier restaurant it sets and clears the flag', async () => {
    expect((await call('PUT', '/r/courier-availability', { available: false })).status).toBe(409);
    await call('PUT', '/r/settings', {
      deliveryProvider: 'RESTAURANT',
      ownCourierFee: 30000,
      ownCourierRadiusKm: 5,
      fallbackToLoghmechi: true,
    });
    const off = await json(await call('PUT', '/r/courier-availability', { available: false }));
    expect(off).toMatchObject({ ownCourierAvailableToday: false, fallbackToLoghmechi: true });
    expect(new Date(off.ownCourierUnavailableUntil).getTime()).toBeGreaterThan(Date.now());
    expect(matches('RestaurantSettings', off)).toEqual([]);
    const on = await json(await call('PUT', '/r/courier-availability', { available: true }));
    expect(on).toMatchObject({ ownCourierAvailableToday: true, ownCourierUnavailableUntil: null });
  });
});

describe('rescue with a Dokoon courier (D-249)', () => {
  it('offers request_loghmechi_courier on a prep own-courier order, quotes, then moves it to LOGHMECHI', async () => {
    const before = await json(await call('GET', '/r/orders/o8'));
    expect(before.allowedActions).toContain('request_loghmechi_courier');
    const q = await json(await call('POST', '/r/orders/o8/loghmechi-courier/quote'));
    expect(matches('LoghmechiCourierQuote', q)).toEqual([]);
    expect(q.difference).toBe(Math.max(0, q.loghmechiFee - q.customerPaidFee));
    expect(
      (await call('POST', '/r/orders/o8/loghmechi-courier', { quoteId: q.quoteId, acknowledged: false }))
        .status,
    ).toBe(400);
    expect(
      (await call('POST', '/r/orders/o8/loghmechi-courier', { quoteId: 'stale', acknowledged: true })).status,
    ).toBe(409);
    const res = await call('POST', '/r/orders/o8/loghmechi-courier', {
      quoteId: q.quoteId,
      acknowledged: true,
    });
    const after = await json(res);
    expect(after).toMatchObject({
      deliveryProvider: 'LOGHMECHI',
      providerChange: { from: 'RESTAURANT', to: 'LOGHMECHI', reason: 'RESTAURANT_COURIER_UNAVAILABLE' },
    });
    expect(after.allowedActions).not.toContain('request_loghmechi_courier');
    expect(after.recipient.phoneFull).toBe(false);
    expect(matches('Order', after)).toEqual([]);
    if (q.difference > 0)
      expect(after.finance.adjustments.at(-1)).toMatchObject({
        kind: 'COURIER_RESCUE_DIFF',
        amount: -q.difference,
        payer: 'RESTAURANT',
      });
    // Second request: the action is gone.
    expect((await call('POST', '/r/orders/o8/loghmechi-courier/quote')).status).toBe(409);
  });

  it('reject reasons carry a fault', async () => {
    const reasons = await json(await call('GET', '/r/reject-reasons'));
    expect(
      reasons.every((r: Json) => ['RESTAURANT', 'LOGHMECHI', 'CUSTOMER', 'NONE'].includes(r.fault)),
    ).toBe(true);
  });
});

describe('partner terms (D-250)', () => {
  it('serves the terms, the profile says accepted, and accept checks the version', async () => {
    const terms = await json(await call('GET', '/r/terms'));
    expect(matches('PartnerTerms', terms)).toEqual([]);
    expect(await json(await call('GET', '/r/me'))).toMatchObject({
      termsAccepted: true,
      termsVersion: terms.version,
    });
    expect((await call('POST', '/r/terms/accept', { version: 'old' })).status).toBe(409);
    expect((await call('POST', '/r/terms/accept', { version: terms.version })).status).toBe(200);
  });
});

describe('new orders follow the courier switch (KAN-279)', () => {
  const own = (fallback: boolean) =>
    call('PUT', '/r/settings', {
      deliveryProvider: 'RESTAURANT',
      ownCourierFee: 30000,
      ownCourierRadiusKm: 5,
      fallbackToLoghmechi: fallback,
    });

  it('own courier while available; Dokoon courier while off with the fallback; pickup only without it', async () => {
    const { addIncomingOrder } = await import('./db');
    await own(true);
    expect(addIncomingOrder()).toMatchObject({ deliveryProvider: 'RESTAURANT', deliveryFee: 30000 });
    await call('PUT', '/r/courier-availability', { available: false });
    expect(addIncomingOrder()).toMatchObject({ fulfillmentType: 'DELIVERY', deliveryProvider: 'LOGHMECHI' });
    await own(false);
    expect(addIncomingOrder()).toMatchObject({ fulfillmentType: 'PICKUP', deliveryFee: 0 });
    await call('PUT', '/r/courier-availability', { available: true });
    expect(addIncomingOrder()).toMatchObject({ deliveryProvider: 'RESTAURANT' });
  });
});
