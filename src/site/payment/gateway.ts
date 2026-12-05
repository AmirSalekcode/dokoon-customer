import type { PaymentInit } from '@/api/types';
import { parsePaymentReturn, type PaymentProvider } from '@/providers/payment/PaymentProvider';

export class GatewayNotAllowedError extends Error {
  constructor() {
    super('Gateway URL is not on an allowed host');
    this.name = 'GatewayNotAllowedError';
  }
}

/** The server's gateway URL if it is https on one of `hosts` (exact host, no user info); otherwise null. */
export function allowedGatewayUrl(raw: string | undefined, hosts: string[]): string | null {
  if (!raw || !/^https:\/\//i.test(raw)) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
    return hosts.includes(u.hostname.toLowerCase()) ? u.href : null;
  } catch {
    return null;
  }
}

/**
 * The website's PaymentProvider (D-156): the server created the payment; the page leaves for the gateway
 * with a full redirect, only to an allowed host. The return is read from the server, never from the URL.
 */
export function createRedirectPayment(
  hosts: string[],
  leave: (url: string) => void = (url) => window.location.assign(url),
): PaymentProvider {
  return {
    id: 'zibal',
    open: async (init: PaymentInit) => {
      const url = allowedGatewayUrl(init.redirectUrl, hosts);
      if (!url) throw new GatewayNotAllowedError();
      leave(url);
    },
    parseReturn: parsePaymentReturn,
  };
}
