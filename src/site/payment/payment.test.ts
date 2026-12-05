import { describe, expect, it, vi } from 'vitest';
import { readSiteConfig } from '../config/site';
import { allowedGatewayUrl, createRedirectPayment, GatewayNotAllowedError } from './gateway';
import { paymentOutcome } from './outcome';

// KAN-154: the gateway URL comes from the server and must be on an allowed host (VITE_PAYMENT_HOSTS);
// what the page shows comes only from the server's order.
const hosts = ['gateway.zibal.ir', 'www.zarinpal.com'];

describe('VITE_PAYMENT_HOSTS', () => {
  it('is a comma list of host names; anything else is dropped', () => {
    expect(
      readSiteConfig({ VITE_PAYMENT_HOSTS: ' gateway.zibal.ir, WWW.zarinpal.com ,https://x.ir/,a b' })
        .paymentHosts,
    ).toEqual(['gateway.zibal.ir', 'www.zarinpal.com']);
    expect(readSiteConfig({}).paymentHosts).toEqual([]);
  });
});

describe('gateway allowlist', () => {
  it('allows https on a listed host', () => {
    expect(allowedGatewayUrl('https://gateway.zibal.ir/start/abc', hosts)).toBe(
      'https://gateway.zibal.ir/start/abc',
    );
  });

  it.each([
    'http://gateway.zibal.ir/start/abc',
    'https://evil.ir/start/abc',
    'https://gateway.zibal.ir.evil.ir/x',
    'https://evil.ir@gateway.zibal.ir/x',
    'https://user:pw@gateway.zibal.ir/x',
    'javascript:alert(1)',
    '//gateway.zibal.ir/x',
    '',
  ])('refuses %s', (url) => {
    expect(allowedGatewayUrl(url, hosts)).toBeNull();
  });

  it('opens an allowed gateway and never one outside the list', async () => {
    const go = vi.fn();
    const pay = createRedirectPayment(hosts, go);
    await pay.open({ redirectUrl: 'https://gateway.zibal.ir/start/abc' });
    expect(go).toHaveBeenCalledWith('https://gateway.zibal.ir/start/abc');
    await expect(pay.open({ redirectUrl: 'https://evil.ir/pay' })).rejects.toBeInstanceOf(
      GatewayNotAllowedError,
    );
    expect(go).toHaveBeenCalledTimes(1);
  });
});

describe('payment outcome from the server order', () => {
  it.each([
    [{ payMethod: 'online', status: 'PLACED', paymentStatus: 'paid' }, 'paid'],
    [{ payMethod: 'online', status: 'PENDING_PAYMENT', paymentStatus: 'failed' }, 'failed'],
    [{ payMethod: 'online', status: 'PAYMENT_FAILED', paymentStatus: 'failed' }, 'failed'],
    [{ payMethod: 'online', status: 'EXPIRED', paymentStatus: 'pending' }, 'failed'],
    [{ payMethod: 'online', status: 'PENDING_PAYMENT', paymentStatus: 'pending' }, 'pending'],
    [{ payMethod: 'cash', status: 'PLACED', paymentStatus: 'cash_due' }, 'cash'],
  ] as const)('%o → %s', (order, outcome) => {
    expect(paymentOutcome(order)).toBe(outcome);
  });
});
