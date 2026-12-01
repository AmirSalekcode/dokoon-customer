import { describe, expect, it } from 'vitest';
import { afterLogin, type LoginResult } from './afterLogin';

// KAN-143/144: where a successful code takes each kind of account (the server's answer decides).
const customer = (r: Partial<Extract<LoginResult, { role: 'customer' }>> = {}): LoginResult => ({
  role: 'customer',
  isNewUser: false,
  hasName: true,
  ...r,
});

describe('afterLogin', () => {
  it.each<[string, LoginResult, string | null, string]>([
    ['customer, no target', customer(), null, '/'],
    ['customer, target', customer(), '/checkout', '/checkout'],
    ['customer, panel target is not theirs', customer(), '/panel/menu', '/'],
    ['new customer', customer({ isNewUser: true }), null, '/setup'],
    ['new customer keeps the target', customer({ isNewUser: true }), '/cart', '/setup?after=%2Fcart'],
    ['customer without a name', customer({ hasName: false }), null, '/setup'],
    ['number with a restaurant', customer({ hasRestaurant: true }), null, '/setup/role-mismatch'],
    [
      'number with a restaurant, new profile',
      customer({ hasRestaurant: true, isNewUser: true }),
      null,
      '/setup/role-mismatch',
    ],
    ['approved owner', { role: 'owner', status: 'active' }, null, '/panel'],
    ['approved owner, panel target', { role: 'owner', status: 'active' }, '/panel/hours', '/panel/hours'],
    ['approved owner, customer target', { role: 'owner', status: 'active' }, '/orders', '/panel'],
    ['pending restaurant', { role: 'owner', status: 'pending' }, null, '/setup/no-owner'],
    ['needs documents', { role: 'owner', status: 'needs_docs' }, '/panel', '/setup/no-owner'],
    ['rejected', { role: 'owner', status: 'rejected' }, null, '/setup/no-owner'],
    ['no restaurant', { role: 'owner', status: undefined }, null, '/setup/no-owner'],
  ])('%s', (_, result, after, url) => {
    expect(afterLogin(result, after)).toBe(url);
  });
});
