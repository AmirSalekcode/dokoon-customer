import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { api } from '@/api/client';
import type { OrderDraft, Quote } from '@/api/types';
import { useCart } from '@/cart/cart';
import { PRICE_CHANGED_TEXT, repricedLines, toDraft, type PayMethod } from './checkoutModel';
import { toast } from '@/ui/toast';

export {
  PRICE_CHANGED_TEXT,
  repricedLines,
  summaryRows,
  toDraft,
  unavailableFoods,
  type PayMethod,
} from './checkoutModel';

interface Settled {
  key: string;
  quote: Quote | null;
  error: unknown;
}

/**
 * Server-side price check (POST /checkout/quote) of the shared cart. Re-quotes whenever the cart,
 * promo or address changes; keeps showing the last quote while the next one loads (no flicker).
 */
export function useQuote(addressId = '') {
  const cart = useCart();
  const draft = toDraft(cart, { addressId });
  const key = cart.lines.length ? JSON.stringify(draft) : '';
  const [tick, setTick] = useState(0);
  const [settled, setSettled] = useState<Settled | null>(null);
  const fullKey = `${key}#${tick}`;

  useEffect(() => {
    if (!key) return;
    let alive = true;
    api
      .POST('/checkout/quote', { body: JSON.parse(key) as OrderDraft })
      .then(({ data, error }) => {
        if (!alive) return;
        setSettled(
          error !== undefined
            ? { key: fullKey, quote: null, error }
            : { key: fullKey, quote: data ?? null, error: null },
        );
      })
      .catch((error: unknown) => alive && setSettled({ key: fullKey, quote: null, error }));
    return () => {
      alive = false;
    };
  }, [key, fullKey]);

  // A food discount that ended (or any server price change) while the food sat in the cart: take the
  // server price and say so with the same message as a 409 on POST /orders (D-66, D-131).
  useEffect(() => {
    const changes = repricedLines(useCart.getState().lines, settled?.quote);
    if (!changes.length) return;
    useCart.getState().reprice(changes);
    toast(PRICE_CHANGED_TEXT, 'error');
  }, [settled]);

  const loading = !!key && settled?.key !== fullKey;
  const lastGood = settled?.quote ?? null;
  return {
    quote: lastGood,
    error: !loading && settled?.error ? settled.error : null,
    loading,
    retry: () => setTick((t) => t + 1),
  };
}

/** Chosen payment method; kept across checkout ↔ gateway ↔ payfail («انتخاب پرداخت نقدی»). */
export const usePayMethod = create<{ method: PayMethod; set: (m: PayMethod) => void }>((set) => ({
  method: 'online',
  set: (method) => set({ method }),
}));
