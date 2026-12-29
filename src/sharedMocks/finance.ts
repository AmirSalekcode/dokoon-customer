import raw from '../../contract/finance-examples.json?raw';

/**
 * The server finance vectors (contract/finance-examples.json, D-209/D-210/D-216) as the mocks serve them.
 * Mocks never compute commission: every per-order number is a row of this file, and a mock settlement only
 * adds rows up (what the server's settlement job does). Mock/demo builds and tests only.
 */
export interface FinanceExample {
  id: string;
  section: string;
  label: string;
  fulfillmentType: 'DELIVERY' | 'PICKUP';
  deliveryProvider: 'LOGHMECHI' | 'RESTAURANT' | null;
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
}

export const FINANCE_EXAMPLES: FinanceExample[] = (JSON.parse(raw) as { examples: FinanceExample[] })
  .examples;

export function financeExample(id: string): FinanceExample {
  const row = FINANCE_EXAMPLES.find((r) => r.id === id);
  if (!row) throw new Error(`finance example ${id} not in contract/finance-examples.json`);
  return row;
}

/** The `OrderFinance` body of a fixture row (restaurant contract). */
export function orderFinance(id: string) {
  const r = financeExample(id);
  return {
    itemsTotal: r.itemsTotal,
    restaurantDiscount: r.restaurantDiscount,
    loghmechiDiscount: r.loghmechiDiscount,
    deliveryFee: r.deliveryFee,
    grossTotal: r.grossTotal,
    customerPays: r.customerPays,
    commissionRate: r.commissionRate,
    commission: r.commission,
    loghmechiCourierFee: r.loghmechiCourierFee,
    restaurantShare: r.restaurantShare,
    cashReceivedByRestaurant: r.cashReceivedByRestaurant,
    restaurantDue: r.restaurantDue,
    adjustments: [] as never[],
  };
}
