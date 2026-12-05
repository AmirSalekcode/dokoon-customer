import type { OrderDraft, Quote } from '@/api/types';
import type { CartLine, CartState } from '@/cart/cart';
import { formatMoney } from '@/lib/format';

/**
 * Pure checkout helpers shared by the customer app and the public site (no API client, no store), so both
 * build the same OrderDraft and read the server quote the same way.
 */
export type PayMethod = 'online' | 'cash';

/** Shown when the server price differs from the cart (quote) or POST /orders answers 409. */
export const PRICE_CHANGED_TEXT = 'قیمت یا موجودی تغییر کرد؛ سفارش را دوباره بررسی کنید.';

/**
 * Lines whose server unit price differs from the cart (e.g. a food discount ended, D-131/D-66). The quote
 * lists lines in cart order; a quote that does not line up with the cart (stale) is ignored.
 */
export function repricedLines(
  lines: Pick<CartLine, 'lineId' | 'foodId' | 'unitPrice'>[],
  quote: Quote | null | undefined,
): { lineId: string; unitPrice: number }[] {
  const q = quote?.lines ?? [];
  if (q.length !== lines.length || lines.some((l, i) => q[i].foodId !== l.foodId)) return [];
  return lines.flatMap((l, i) => {
    const unit = q[i].unitPrice;
    return typeof unit === 'number' && unit !== l.unitPrice ? [{ lineId: l.lineId, unitPrice: unit }] : [];
  });
}

/** Cart → contract OrderDraft. Server prices win; clientUnitPrice is only for mismatch detection. */
export function toDraft(
  cart: Pick<CartState, 'restaurant' | 'lines' | 'note' | 'promoCode'>,
  extra: { addressId?: string; payMethod?: PayMethod; recipient?: OrderDraft['recipient'] } = {},
): OrderDraft {
  return {
    restaurantId: cart.restaurant?.id ?? '',
    lines: cart.lines.map((l) => ({
      foodId: l.foodId,
      qty: l.qty,
      optionIds: l.options.map((o) => o.id),
      clientUnitPrice: l.unitPrice,
    })),
    addressId: extra.addressId ?? '',
    payMethod: extra.payMethod ?? 'online',
    ...(extra.recipient ? { recipient: extra.recipient } : {}),
    ...(cart.promoCode ? { promoCode: cart.promoCode } : {}),
    ...(cart.note.trim() ? { note: cart.note.trim() } : {}),
  };
}

/** Quote → PriceSummary rows (shared by cart and checkout). */
export function summaryRows(q: Pick<Quote, 'itemsTotal' | 'deliveryFee' | 'discount'>) {
  const rows: { label: string; value: string; tone?: 'good' }[] = [
    { label: 'جمع غذاها', value: formatMoney(q.itemsTotal ?? 0) },
    q.deliveryFee
      ? { label: 'هزینه‌ی ارسال', value: formatMoney(q.deliveryFee) }
      : { label: 'هزینه‌ی ارسال', value: 'رایگان', tone: 'good' },
  ];
  if (q.discount) rows.push({ label: 'تخفیف', value: `−${formatMoney(q.discount)}`, tone: 'good' });
  return rows;
}

/** Lines the server says are unavailable (by foodId). */
export const unavailableFoods = (q: Quote | null) =>
  new Set((q?.lines ?? []).filter((l) => l.available === false).map((l) => l.foodId!));
