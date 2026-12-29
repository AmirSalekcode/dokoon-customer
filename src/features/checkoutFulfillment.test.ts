import { describe, expect, it } from 'vitest';
import type { Quote } from '@/api/types';
import {
  cashLabel,
  changedQuote,
  effectiveFulfillment,
  fulfillmentChoices,
  recipientFor,
  summaryRows,
  toDraft,
} from './checkoutModel';
import { BRAND } from '@/brand';

// KAN-263 (D-207, work order §1.4): pure helpers shared by the app and the site.
const cart = {
  restaurant: { id: 'r1', name: 'x' },
  lines: [{ lineId: 'l1', foodId: 'f1', title: 't', unitPrice: 100, qty: 1, options: [] }],
  note: '',
  promoCode: '',
};
const quote = (over: Partial<Quote> = {}): Quote => ({
  itemsTotal: 100000,
  deliveryFee: 20000,
  total: 120000,
  fulfillmentType: 'DELIVERY',
  fulfillmentOptions: [
    {
      fulfillmentType: 'DELIVERY',
      deliveryProvider: 'LOGHMECHI',
      available: true,
      deliveryFee: 20000,
      total: 120000,
    },
    { fulfillmentType: 'PICKUP', deliveryProvider: null, available: true, deliveryFee: 0, total: 100000 },
  ],
  ...over,
});

describe('delivery method helpers', () => {
  it('names the delivery card after the restaurant courier, from the server option', () => {
    expect(fulfillmentChoices(quote()).map((c) => [c.title, c.sub, c.available])).toEqual([
      [`ارسال با پیک ${BRAND.name}`, 'هزینه‌ی ارسال ۲۰٬۰۰۰ تومان', true],
      ['مراجعهٔ حضوری', 'تحویل از رستوران، بدون هزینه‌ی ارسال', true],
    ]);
    const own = quote();
    own.fulfillmentOptions![0] = {
      ...own.fulfillmentOptions![0],
      deliveryProvider: 'RESTAURANT',
      available: false,
      unavailableCode: 'OUT_OF_DELIVERY_RANGE',
      unavailableMessage: 'خارج از محدودهٔ ارسال این رستوران',
    };
    expect(fulfillmentChoices(own)[0]).toMatchObject({
      title: 'ارسال با پیک رستوران',
      sub: 'خارج از محدودهٔ ارسال این رستوران',
      available: false,
    });
  });

  it('an unknown delivery fee (guest, no address) is never shown as free', () => {
    const guest = quote({ deliveryFee: undefined });
    guest.fulfillmentOptions![0] = { ...guest.fulfillmentOptions![0], deliveryFee: undefined };
    expect(summaryRows(guest)[1]).toEqual({ label: 'هزینه‌ی ارسال', value: 'بعد از انتخاب آدرس' });
    expect(fulfillmentChoices(guest)[0].sub).toBe('هزینه‌ی ارسال بعد از انتخاب آدرس معلوم می‌شود');
  });

  it('cash label per method', () => {
    expect(cashLabel('DELIVERY')).toBe('پرداخت نقدی به پیک');
    expect(cashLabel('PICKUP')).toBe('پرداخت نقدی در رستوران');
  });

  it('pickup has no delivery-fee row; delivery keeps it', () => {
    expect(summaryRows(quote()).map((r) => r.label)).toContain('هزینه‌ی ارسال');
    expect(
      summaryRows(quote({ fulfillmentType: 'PICKUP', deliveryFee: 0 })).map((r) => r.label),
    ).not.toContain('هزینه‌ی ارسال');
  });

  it('provider null → pickup; out of range keeps the choice', () => {
    const none = quote();
    none.fulfillmentOptions![0] = {
      ...none.fulfillmentOptions![0],
      available: false,
      unavailableCode: 'DELIVERY_UNAVAILABLE',
    };
    expect(effectiveFulfillment('DELIVERY', none)).toBe('PICKUP');
    const far = quote();
    far.fulfillmentOptions![0] = {
      ...far.fulfillmentOptions![0],
      available: false,
      unavailableCode: 'OUT_OF_DELIVERY_RANGE',
    };
    expect(effectiveFulfillment('DELIVERY', far)).toBe('DELIVERY');
  });

  it('a pickup order has no addressId but keeps the method and quoteId', () => {
    const d = toDraft(cart, { fulfillmentType: 'PICKUP', addressId: '', quoteId: 'q1' });
    expect(d).toMatchObject({ fulfillmentType: 'PICKUP', quoteId: 'q1' });
    expect(d).not.toHaveProperty('addressId');
    expect(toDraft(cart, { fulfillmentType: 'PICKUP', addressId: 'a1' }).addressId).toBe('a1');
    expect(toDraft(cart, {})).not.toHaveProperty('addressId');
  });

  it('recipient: name + phone in both methods', () => {
    const me = { name: 'امیر', phone: '09131234567' };
    expect(recipientFor('PICKUP', 'self', { name: '', phone: '' }, me)).toEqual({ mode: 'self', ...me });
    expect(recipientFor('PICKUP', 'self', { name: '', phone: '' }, null)).toBeNull();
    expect(recipientFor('PICKUP', 'self', { name: 'سارا', phone: '۰۹۱۲۱۲۳۴۵۶۷' }, null)).toEqual({
      mode: 'self',
      name: 'سارا',
      phone: '09121234567',
    });
    expect(recipientFor('DELIVERY', 'self', { name: '', phone: '' }, null)).toEqual({ mode: 'self' });
    expect(recipientFor('DELIVERY', 'other', { name: 'س', phone: '0912' }, me)).toBeNull();
  });

  it('reads the new quote of a 409 FULFILLMENT_CHANGED only', () => {
    const q = quote();
    expect(changedQuote({ code: 'FULFILLMENT_CHANGED', details: { quote: q } })).toBe(q);
    expect(changedQuote({ code: 'PRICE_CHANGED' })).toBeNull();
  });
});
