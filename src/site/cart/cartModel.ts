import type { Quote } from '@/api/types';
import { cartItemsTotal, type CartLine } from '@/cart/cart';
import { unavailableFoods } from '@/features/checkoutModel';

/** The amount on «ادامه»: the server's total once quoted, the cart's own sum before that. */
export const cartTotal = (
  lines: Pick<CartLine, 'unitPrice' | 'qty'>[],
  quote: Pick<Quote, 'total'> | null | undefined,
) => quote?.total ?? cartItemsTotal({ lines: lines as CartLine[] });

/**
 * Why checkout is blocked, or ''. There is no minimum order (D-151): a `minOrder`/`belowMinBy` from the
 * server is ignored; only unavailable foods block, the same as the customer app.
 */
export const cartBlock = (quote: Pick<Quote, 'lines' | 'minOrder' | 'belowMinBy'> | null | undefined) =>
  unavailableFoods((quote ?? null) as Quote | null).size > 0 ? 'غذاهای ناموجود را از سبد حذف کنید' : '';
