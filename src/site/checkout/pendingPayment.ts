import { create } from 'zustand';

export interface PendingPayment {
  orderId: string;
  /** Gateway URL the server returned with the order; checked against the allowlist before use (KAN-154). */
  redirectUrl: string;
}

/**
 * The payment that checkout just started, in memory only (never in web storage or the URL). After a
 * reload the gateway page asks the server for a fresh attempt instead.
 */
export const usePendingPayment = create<{
  pending: PendingPayment | null;
  set: (p: PendingPayment) => void;
  clear: () => void;
}>((set) => ({
  pending: null,
  set: (pending) => set({ pending }),
  clear: () => set({ pending: null }),
}));
