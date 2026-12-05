import { useEffect, useState } from 'react';
import type { OrderDraft, Quote } from '@/api/types';
import { useCart } from '@/cart/cart';
import { PRICE_CHANGED_TEXT, repricedLines, toDraft } from '@/features/checkoutModel';
import { toast } from '@/ui/toast';
import { siteApi } from '../auth/session';

interface Settled {
  key: string;
  quote: Quote | null;
  error: unknown;
}

/**
 * The customer app's `useQuote` on the site's cookie-session client: POST /checkout/quote of the shared
 * cart, again whenever the cart, promo or address changes; the last quote stays while the next loads.
 * `enabled` is false for a guest (the quote needs a signed-in customer).
 */
export function useSiteQuote({
  addressId = '',
  enabled = true,
}: { addressId?: string; enabled?: boolean } = {}) {
  const cart = useCart();
  const draft = toDraft(cart, { addressId });
  const key = enabled && cart.lines.length ? JSON.stringify(draft) : '';
  const [tick, setTick] = useState(0);
  const [settled, setSettled] = useState<Settled | null>(null);
  const fullKey = `${key}#${tick}`;

  useEffect(() => {
    if (!key) return;
    let alive = true;
    siteApi()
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

  // The server price won (D-66, D-131): take it and say so, as the app does.
  useEffect(() => {
    const changes = repricedLines(useCart.getState().lines, settled?.quote);
    if (!changes.length) return;
    useCart.getState().reprice(changes);
    toast(PRICE_CHANGED_TEXT, 'error');
  }, [settled]);

  const loading = !!key && settled?.key !== fullKey;
  return {
    quote: key ? (settled?.quote ?? null) : null,
    error: !loading && key && settled?.error ? settled.error : null,
    loading,
    retry: () => setTick((t) => t + 1),
  };
}
