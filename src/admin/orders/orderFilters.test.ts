import { readListQuery } from '../table/listQuery';
import { ORDERS_QUERY, serverFilters } from './orderFilters';

describe('order list filters (KAN-218)', () => {
  it('maps the three delivery methods to the contract filters', () => {
    expect(serverFilters({ method: 'LOGHMECHI' })).toEqual({
      fulfillmentType: 'DELIVERY',
      deliveryProvider: 'LOGHMECHI',
    });
    expect(serverFilters({ method: 'RESTAURANT' })).toEqual({
      fulfillmentType: 'DELIVERY',
      deliveryProvider: 'RESTAURANT',
    });
    expect(serverFilters({ method: 'PICKUP' })).toEqual({ fulfillmentType: 'PICKUP' });
  });
  it('renames the restaurant and keeps a valid range only', () => {
    expect(serverFilters({ status: 'NEW', restaurant: 'r1', from: '2026-12-01', to: '2026-12-05' })).toEqual({
      status: 'NEW',
      restaurantId: 'r1',
      from: '2026-12-01',
      to: '2026-12-05',
    });
    expect(serverFilters({ from: '2026-12-05', to: '2026-12-01' })).toEqual({});
    expect(serverFilters({ from: '2026-12-05' })).toEqual({});
  });
  it('reads only known values from the URL', () => {
    const q = readListQuery(new URLSearchParams('status=BOGUS&method=PICKUP&restaurant=r1'), ORDERS_QUERY);
    expect(q.filters).toEqual({ method: 'PICKUP', restaurant: 'r1' });
  });
});
