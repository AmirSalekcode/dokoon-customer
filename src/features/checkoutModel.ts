import type { DeliveryProvider, FulfillmentType, OrderDraft, Quote } from '@/api/types';
import type { CartLine, CartState } from '@/cart/cart';
import { formatMoney, isValidPhone, normalizePhone } from '@/lib/format';
import { BRAND } from '@/brand';

/**
 * Pure checkout helpers shared by the customer app and the public site (no API client, no store), so both
 * build the same OrderDraft and read the server quote the same way.
 */
export type PayMethod = 'online' | 'cash';
export type { FulfillmentType };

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

/**
 * Cart → contract OrderDraft. Server prices win; clientUnitPrice is only for mismatch detection.
 * `fulfillmentType` (D-207): a PICKUP draft may still carry the selected address, so the quote can say
 * whether delivery would reach it (the server ignores it for PICKUP); an empty one is left out.
 */
export function toDraft(
  cart: Pick<CartState, 'restaurant' | 'lines' | 'note' | 'promoCode'>,
  extra: {
    addressId?: string;
    payMethod?: PayMethod;
    recipient?: OrderDraft['recipient'];
    fulfillmentType?: FulfillmentType;
    quoteId?: string;
  } = {},
): OrderDraft {
  return {
    restaurantId: cart.restaurant?.id ?? '',
    lines: cart.lines.map((l) => ({
      foodId: l.foodId,
      qty: l.qty,
      optionIds: l.options.map((o) => o.id),
      clientUnitPrice: l.unitPrice,
    })),
    ...(extra.fulfillmentType ? { fulfillmentType: extra.fulfillmentType } : {}),
    // No address (a guest, or pickup): leave it out, an empty id is not a valid one.
    ...(extra.addressId ? { addressId: extra.addressId } : {}),
    payMethod: extra.payMethod ?? 'online',
    ...(extra.recipient ? { recipient: extra.recipient } : {}),
    ...(cart.promoCode ? { promoCode: cart.promoCode } : {}),
    ...(cart.note.trim() ? { note: cart.note.trim() } : {}),
    ...(extra.quoteId ? { quoteId: extra.quoteId } : {}),
  } as OrderDraft;
}

/** The draft with the pickup recipient the server asks for; delivery takes it from the address. */
export const withRecipient = (draft: OrderDraft, recipient?: OrderDraft['recipient'] | null): OrderDraft =>
  draft.fulfillmentType === 'PICKUP' && recipient ? { ...draft, recipient } : draft;

/**
 * What the server still needs before it prices a signed-in customer's cart ('' = nothing): an address for
 * delivery, a name and phone for pickup; without them it answers 422. A guest is priced without either.
 */
export type QuoteNeed = '' | 'address' | 'recipient';
export const quoteNeed = (o: {
  signedIn: boolean;
  type?: FulfillmentType;
  addressId: string;
  recipient?: OrderDraft['recipient'] | null;
}): QuoteNeed =>
  !o.signedIn
    ? ''
    : o.type === 'PICKUP'
      ? o.recipient?.name && o.recipient.phone
        ? ''
        : 'recipient'
      : o.addressId
        ? ''
        : 'address';

/** Shown instead of the price while `quoteNeed` is not empty. */
export const NEED_TEXT = {
  address: 'هزینه‌ی ارسال و مبلغ نهایی بعد از انتخاب آدرس محاسبه می‌شود.',
  recipient: 'برای محاسبه‌ی مبلغ، نام و موبایل تحویل‌گیرنده را وارد کنید.',
};

/** Quote → PriceSummary rows (shared by cart and checkout). PICKUP has no delivery-fee row (§1.4). */
export function summaryRows(
  q: Pick<Quote, 'itemsTotal' | 'deliveryFee' | 'discount'> & Partial<Pick<Quote, 'fulfillmentType'>>,
) {
  const rows: { label: string; value: string; tone?: 'good' }[] = [
    { label: 'جمع غذاها', value: formatMoney(q.itemsTotal ?? 0) },
  ];
  if (q.fulfillmentType !== 'PICKUP')
    rows.push(
      q.deliveryFee == null
        ? { label: 'هزینه‌ی ارسال', value: 'بعد از انتخاب آدرس' }
        : q.deliveryFee
          ? { label: 'هزینه‌ی ارسال', value: formatMoney(q.deliveryFee) }
          : { label: 'هزینه‌ی ارسال', value: 'رایگان', tone: 'good' },
    );
  if (q.discount) rows.push({ label: 'تخفیف', value: `−${formatMoney(q.discount)}`, tone: 'good' });
  return rows;
}

/** The server's promo message; its codes (`PROMO_…`) are never shown to the customer as they are. */
export const promoText = (message: string | undefined) =>
  !message?.startsWith('PROMO_')
    ? message
    : message === 'PROMO_SIGN_IN_REQUIRED'
      ? 'برای استفاده از کد تخفیف وارد شوید'
      : 'این کد تخفیف قابل استفاده نیست';

/** Lines the server says are unavailable (by foodId). */
export const unavailableFoods = (q: Quote | null) =>
  new Set((q?.lines ?? []).filter((l) => l.available === false).map((l) => l.foodId!));

/* ---------- Delivery method (D-207, work order §1.4, KAN-263) ---------- */

export const PICKUP_TITLE = 'مراجعهٔ حضوری';

/** «ارسال با پیک رستوران» / «ارسال با پیک دکون»: the courier type is the restaurant's, never the customer's. */
export const deliveryTitle = (provider: DeliveryProvider | null | undefined) =>
  provider === 'RESTAURANT'
    ? 'ارسال با پیک رستوران'
    : provider === 'LOGHMECHI'
      ? `ارسال با پیک ${BRAND.name}`
      : 'ارسال با پیک';

export const fulfillmentTitle = (type: FulfillmentType, provider: DeliveryProvider | null | undefined) =>
  type === 'PICKUP' ? PICKUP_TITLE : deliveryTitle(provider);

/** Cash label per method (§1.4 table): the courier collects it, or the restaurant does. */
export const cashLabel = (type: FulfillmentType) =>
  type === 'PICKUP' ? 'پرداخت نقدی در رستوران' : 'پرداخت نقدی به پیک';

/** Payment result for a cash order: who collects the amount (§1.4) — the courier on delivery, the restaurant on pickup. */
export const cashDueLabel = (type: FulfillmentType) =>
  type === 'PICKUP' ? 'مبلغ قابل پرداخت در رستوران' : 'مبلغ قابل پرداخت هنگام تحویل';

export const cashHint = (type: FulfillmentType) =>
  type === 'PICKUP' ? 'مبلغ را هنگام تحویل گرفتن در رستوران بپردازید' : 'مبلغ را هنگام تحویل به پیک بپردازید';

export interface FulfillmentChoice {
  type: FulfillmentType;
  title: string;
  sub: string;
  available: boolean;
}

/**
 * The selector's two cards, straight from `Quote.fulfillmentOptions` (always both): the delivery card names
 * the restaurant's courier and its fee, or the server's reason when it cannot deliver (out of range, no
 * provider); pickup has no fee. Nothing is computed here. Before the first quote is possible (`need`), both
 * can be picked: the quote that follows decides.
 */
export function fulfillmentChoices(q: Quote | null | undefined, need: QuoteNeed = ''): FulfillmentChoice[] {
  if (!q && need)
    return [
      {
        type: 'DELIVERY',
        title: deliveryTitle(null),
        sub: 'هزینه‌ی ارسال بعد از انتخاب آدرس معلوم می‌شود',
        available: true,
      },
      {
        type: 'PICKUP',
        title: PICKUP_TITLE,
        sub: 'تحویل از رستوران، بدون هزینه‌ی ارسال',
        available: true,
      },
    ];
  const opts = q?.fulfillmentOptions ?? [];
  const delivery = opts.find((o) => o.fulfillmentType === 'DELIVERY');
  const pickup = opts.find((o) => o.fulfillmentType === 'PICKUP');
  const out: FulfillmentChoice[] = [];
  if (delivery)
    out.push({
      type: 'DELIVERY',
      title: deliveryTitle(delivery.deliveryProvider),
      available: delivery.available,
      sub: !delivery.available
        ? (delivery.unavailableMessage ?? 'ارسال برای این سفارش ممکن نیست')
        : delivery.deliveryFee == null
          ? 'هزینه‌ی ارسال بعد از انتخاب آدرس معلوم می‌شود'
          : delivery.deliveryFee
            ? `هزینه‌ی ارسال ${formatMoney(delivery.deliveryFee)}`
            : 'ارسال رایگان',
    });
  if (pickup)
    out.push({
      type: 'PICKUP',
      title: PICKUP_TITLE,
      available: pickup.available,
      sub: pickup.available
        ? 'تحویل از رستوران، بدون هزینه‌ی ارسال'
        : (pickup.unavailableMessage ?? 'مراجعهٔ حضوری ممکن نیست'),
    });
  return out;
}

/**
 * The method in effect: the customer's choice (delivery preselected, D-222 ③), except when the restaurant
 * has no courier at all (`DELIVERY_UNAVAILABLE`, provider null → pickup only, D-222 ②). Out of range keeps
 * delivery selected but disabled, so the customer can pick another address or switch to pickup.
 */
export function effectiveFulfillment(chosen: FulfillmentType, q: Quote | null | undefined): FulfillmentType {
  const delivery = q?.fulfillmentOptions?.find((o) => o.fulfillmentType === 'DELIVERY');
  return chosen === 'DELIVERY' && delivery?.unavailableCode === 'DELIVERY_UNAVAILABLE' ? 'PICKUP' : chosen;
}

/** Whether the quote's option for this method can be ordered. */
export const fulfillmentAvailable = (q: Quote | null | undefined, type: FulfillmentType) =>
  q?.fulfillmentOptions?.find((o) => o.fulfillmentType === type)?.available ?? true;

/** «آماده‌ی تحویل حدود …» for pickup (preparation), «ارسال حدود …» for delivery; both set by the restaurant. */
export function etaText(
  q: Pick<Quote, 'etaMin' | 'etaMax'> | null | undefined,
  type: FulfillmentType,
  fa: (n: number) => string,
) {
  if (q?.etaMin == null || q.etaMax == null)
    return type === 'PICKUP'
      ? 'زمان آماده شدن را رستوران تعیین می‌کند'
      : 'زمان ارسال را رستوران تعیین می‌کند';
  const range = `${fa(q.etaMin)} تا ${fa(q.etaMax)} دقیقه‌ی دیگر`;
  return type === 'PICKUP' ? `آماده‌ی تحویل حدود ${range}` : `ارسال حدود ${range}`;
}

/**
 * Recipient for the draft; null while it is incomplete. Name + phone are required for both methods (§1.4):
 * «برای خودم» takes them from the account; for delivery the selected address also carries them, so an
 * account without a name still sends `{mode:'self'}` there. Pickup has no address: without a usable account
 * name/phone, the form's fields fill in.
 */
export function recipientFor(
  type: FulfillmentType,
  mode: 'self' | 'other',
  form: { name: string; phone: string },
  account: { name?: string | null; phone?: string | null } | null | undefined,
): OrderDraft['recipient'] | null {
  const typed = { name: form.name.trim(), phone: normalizePhone(form.phone) };
  const typedOk = typed.name.length > 1 && isValidPhone(typed.phone);
  if (mode === 'other') return typedOk ? { mode: 'other', ...typed } : null;
  const own = { name: (account?.name ?? '').trim(), phone: normalizePhone(account?.phone ?? '') };
  if (own.name.length > 1 && isValidPhone(own.phone)) return { mode: 'self', ...own };
  if (type === 'DELIVERY') return { mode: 'self' };
  return typedOk ? { mode: 'self', ...typed } : null;
}

/** «برای خودم» + pickup with no usable account name/phone: ask for them. */
export const needsSelfContact = (
  type: FulfillmentType,
  account: { name?: string | null; phone?: string | null } | null | undefined,
) =>
  type === 'PICKUP' &&
  !((account?.name ?? '').trim().length > 1 && isValidPhone(normalizePhone(account?.phone ?? '')));

/** The new Quote of a 409 FULFILLMENT_CHANGED (`details.quote`), or null for any other answer. */
export function changedQuote(err: unknown): Quote | null {
  const e = err as { code?: string; details?: { quote?: Quote } } | undefined;
  return e?.code === 'FULFILLMENT_CHANGED' && e.details?.quote ? e.details.quote : null;
}

export const FULFILLMENT_CHANGED_TEXT = 'روش یا هزینه‌ی ارسال تغییر کرد';
