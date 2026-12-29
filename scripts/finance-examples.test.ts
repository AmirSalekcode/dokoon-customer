import { readFileSync } from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

/**
 * KAN-259 (D-209, D-210, D-216): contract/finance-examples.json holds the work order's §2.3 and §2.4 rows
 * as the reference for the server's shared finance module and for every mock. This test checks the file's
 * shape, the §2.2 formula on every row (integers, commission floored), the expected table values, and that
 * each row fits the restaurant contract's OrderFinance schema.
 */
const root = path.resolve(__dirname, '..');
const read = (f: string) => readFileSync(path.join(root, f), 'utf8');

type Row = {
  id: string;
  section: '2.3' | '2.4';
  label: string;
  fulfillmentType: 'DELIVERY' | 'PICKUP';
  deliveryProvider: 'RESTAURANT' | 'LOGHMECHI' | null;
  payMethod: 'online' | 'cash';
  itemsTotal: number;
  restaurantDiscount: number;
  loghmechiDiscount: number;
  deliveryFee: number;
  commissionRate: number;
  grossTotal: number;
  customerPays: number;
  commission: number;
  loghmechiCourierFee: number;
  restaurantShare: number;
  cashReceivedByRestaurant: number;
  restaurantDue: number;
};

const file = JSON.parse(read('contract/finance-examples.json')) as { examples: Row[] };
const rows = file.examples;

const MONEY = [
  'itemsTotal',
  'restaurantDiscount',
  'loghmechiDiscount',
  'deliveryFee',
  'grossTotal',
  'customerPays',
  'commission',
  'loghmechiCourierFee',
  'restaurantShare',
  'cashReceivedByRestaurant',
  'restaurantDue',
] as const;

const rowSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'id',
    'section',
    'label',
    'fulfillmentType',
    'deliveryProvider',
    'payMethod',
    'commissionRate',
    ...MONEY,
  ],
  properties: {
    id: { type: 'string', minLength: 1 },
    section: { enum: ['2.3', '2.4'] },
    label: { type: 'string', minLength: 1 },
    fulfillmentType: { enum: ['DELIVERY', 'PICKUP'] },
    deliveryProvider: { enum: ['RESTAURANT', 'LOGHMECHI', null] },
    payMethod: { enum: ['online', 'cash'] },
    commissionRate: { type: 'number', exclusiveMinimum: 0, maximum: 100 },
    ...Object.fromEntries(MONEY.map((k) => [k, { type: 'integer' }])),
  },
};

/** §2.2 written once here, only to check the fixture (clients never compute money). */
function expected(r: Row) {
  const grossTotal = r.itemsTotal - r.restaurantDiscount + r.deliveryFee;
  const commission = Math.floor((grossTotal * r.commissionRate) / 100);
  const loghmechiCourierFee =
    r.fulfillmentType === 'DELIVERY' && r.deliveryProvider === 'LOGHMECHI' ? r.deliveryFee : 0;
  const restaurantShare = grossTotal - commission - loghmechiCourierFee;
  const cashAtRestaurant =
    r.payMethod === 'cash' && !(r.fulfillmentType === 'DELIVERY' && r.deliveryProvider === 'LOGHMECHI')
      ? grossTotal - r.loghmechiDiscount // the cash the customer handed over
      : 0;
  return {
    grossTotal,
    commission,
    customerPays: grossTotal - r.loghmechiDiscount,
    loghmechiCourierFee,
    restaurantShare,
    cashReceivedByRestaurant: cashAtRestaurant,
    restaurantDue: restaurantShare - cashAtRestaurant,
  };
}

describe('contract/finance-examples.json', () => {
  it('has every row of work order §2.3 (5) and §2.4 (3)', () => {
    expect(rows.filter((r) => r.section === '2.3')).toHaveLength(5);
    expect(rows.filter((r) => r.section === '2.4')).toHaveLength(3);
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
  });

  it.each(rows.map((r) => [r.id, r] as const))('%s has the fixture shape', (_, r) => {
    const validate = new Ajv2020({ strict: false }).compile(rowSchema);
    expect(validate(r), JSON.stringify(validate.errors)).toBe(true);
    if (r.fulfillmentType === 'PICKUP') {
      expect(r.deliveryProvider).toBeNull();
      expect(r.deliveryFee).toBe(0);
    }
  });

  it.each(rows.map((r) => [r.id, r] as const))('%s follows the §2.2 formula', (_, r) => {
    expect({
      grossTotal: r.grossTotal,
      commission: r.commission,
      customerPays: r.customerPays,
      loghmechiCourierFee: r.loghmechiCourierFee,
      restaurantShare: r.restaurantShare,
      cashReceivedByRestaurant: r.cashReceivedByRestaurant,
      restaurantDue: r.restaurantDue,
    }).toEqual(expected(r));
  });

  it('matches the work order tables (thousand toman)', () => {
    const k = (id: string) => {
      const r = rows.find((x) => x.id === id)!;
      return [r.customerPays, r.commission, r.restaurantShare, r.restaurantDue].map((n) => n / 1000);
    };
    expect(k('loghmechi-courier')).toEqual([550, 66, 434, 434]);
    expect(k('restaurant-courier')).toEqual([550, 66, 484, 484]);
    expect(k('pickup')).toEqual([500, 60, 440, 440]);
    expect(k('restaurant-courier-loghmechi-discount')).toEqual([500, 66, 484, 484]);
    expect(k('restaurant-courier-restaurant-discount')).toEqual([500, 60, 440, 440]);
    expect(k('cash-loghmechi-courier')[3]).toBe(434);
    expect(k('cash-restaurant-courier')[3]).toBe(-66);
    expect(k('cash-pickup')[3]).toBe(-60);
  });

  it('floors the commission (never rounds up)', () => {
    const r = { ...rows[0], itemsTotal: 99_999, deliveryFee: 0, restaurantDiscount: 0 };
    expect(expected(r).commission).toBe(11_999); // 11_999.88
  });

  it('every row fits OrderFinance of the restaurant contract', () => {
    const doc = parse(read('restaurant/dokoon-restaurant-openapi.yaml')) as {
      components: { schemas: Record<string, unknown> };
    };
    const ajv = new Ajv2020({ strict: false });
    ajv.addSchema({ $id: 'doc', components: doc.components });
    const validate = ajv.getSchema('doc#/components/schemas/OrderFinance')!;
    for (const r of rows) {
      const {
        id: _id,
        section: _s,
        label: _l,
        fulfillmentType: _f,
        deliveryProvider: _p,
        payMethod: _m,
        ...finance
      } = r;
      expect(validate(finance), `${r.id}: ${JSON.stringify(validate.errors)}`).toBe(true);
    }
  });
});
