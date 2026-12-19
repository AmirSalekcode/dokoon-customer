import { config } from '@/config/env';
import type { PaymentInit } from '../api/types';

/*
 * «پرداخت بدهی» (KAN-266, D-219): the SERVER creates the payment (`POST /r/debt/payment`, amount = what the
 * server says is owed) and verifies it at the gateway callback; the panel only leaves for the gateway and
 * reads the result when the gateway returns. The return URL carries `?debtPay=ok|fail|cancel` (hint only:
 * the balance is always re-read from `GET /r/debt`).
 */
export type DebtReturn = 'ok' | 'fail' | 'cancel';
export const DEBT_RETURN_PARAM = 'debtPay';

export function parseDebtReturn(url: string): DebtReturn | null {
  try {
    const v = new URL(url, 'https://panel.invalid').searchParams.get(DEBT_RETURN_PARAM);
    return v === 'ok' || v === 'fail' || v === 'cancel' ? v : null;
  } catch {
    return null;
  }
}

/** The return hint in the current address, removed from it so a reload does not show it again. */
export function consumeDebtReturn(): DebtReturn | null {
  const r = parseDebtReturn(window.location.href);
  if (r) {
    const u = new URL(window.location.href);
    u.searchParams.delete(DEBT_RETURN_PARAM);
    window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash);
  }
  return r;
}

export class GatewayUrlError extends Error {}

export interface DebtGateway {
  /** Leaves for the gateway; resolves with a result only when there is no real gateway (mock builds). */
  open(init: PaymentInit): Promise<DebtReturn | 'redirected'>;
}

/** Full redirect to the server's https gateway URL; the mock scheme succeeds at once in mock builds only. */
export const redirectGateway: DebtGateway = {
  async open(init) {
    const url = init.redirectUrl ?? '';
    if (config.useMocks && url.startsWith('mock-gateway://')) return 'ok';
    try {
      const u = new URL(url);
      if (u.protocol !== 'https:' || u.username || u.password) throw new GatewayUrlError();
      window.location.assign(u.href);
      return 'redirected';
    } catch {
      throw new GatewayUrlError('bad gateway url');
    }
  },
};
