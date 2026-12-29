import { useEffect, useRef, useState } from 'react';
import { api } from '@/api/client';
import type { Quote } from '@/api/types';
import { useSession } from '@/auth/session';
import { useCart } from '@/cart/cart';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { EmptyState } from '@/components/library/EmptyState';
import { PickupPlace } from '@/components/library/PickupPlace';
import { PriceSummary } from '@/components/library/PriceSummary';
import { SelectCard } from '@/components/library/SelectCard';
import { TopBar } from '@/components/library/TopBar';
import { ICONS } from '@/components/primitives/Icon';
import { selectedAddress, useAddresses } from '@/features/addresses';
import {
  FULFILLMENT_CHANGED_TEXT,
  NEED_TEXT,
  PRICE_CHANGED_TEXT,
  cashHint,
  cashLabel,
  changedQuote,
  etaText,
  fulfillmentAvailable,
  fulfillmentChoices,
  fulfillmentTitle,
  needsSelfContact,
  recipientFor,
  summaryRows,
  toDraft,
  unavailableFoods,
  usePayMethod,
  useQuote,
  type PayMethod,
} from '@/features/checkout';
import { chosenFulfillment, useFulfillmentChoice } from '@/features/fulfillmentChoice';
import { formatMoney, isValidPhone, toFaDigits } from '@/lib/format';
import { useNav } from '@/nav/nav';
import { toast } from '@/ui/toast';
import type { ScreenProps } from './registry';
import s from './cart/cart.module.css';
import c from './cart/checkout.module.css';

const newKey = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/**
 * Checkout (screen-specs §3 + KAN-249 changelog): «روش تحویل» (delivery with the restaurant's courier or
 * pickup, D-207), recipient, address or the restaurant's address, time (info only), payment, summary. Every
 * amount and option is the server quote's; switching method re-quotes and keeps cart, note and address.
 */
export function CheckoutScreen(_: ScreenProps) {
  const cart = useCart();
  const { back, push, resetTo, openOverlay } = useNav.getState();
  const addresses = useAddresses();
  const address = selectedAddress(addresses);
  const account = useSession((st) => st.user);
  const restaurantId = cart.restaurant?.id ?? '';
  const chosen = useFulfillmentChoice((st) => chosenFulfillment(st, restaurantId));
  const choose = useFulfillmentChoice((st) => st.set);
  const [mode, setMode] = useState<'self' | 'other'>('self');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  // The hook may quote pickup instead of delivery when the restaurant has no courier (D-222 ②).
  const {
    quote,
    loading,
    error,
    need,
    last,
    retry,
    fulfillmentType: type,
  } = useQuote(address?.id ?? '', chosen, recipientFor('PICKUP', mode, { name, phone }, account));
  /** 409 FULFILLMENT_CHANGED: the new quote the customer has to confirm again. */
  const [changed, setChanged] = useState<Quote | null>(null);
  /** 422 CASH_NOT_ALLOWED: the server's text; cash stays visible but disabled. */
  const [cashOff, setCashOff] = useState<string | null>(null);
  const method = usePayMethod((st) => st.method);
  const setMethod = usePayMethod((st) => st.set);
  const [busy, setBusy] = useState(false);
  /** One Idempotency-Key per draft: retries of the same order reuse it. */
  const idem = useRef<{ draft: string; key: string } | null>(null);

  useEffect(() => {
    void useAddresses.getState().load();
  }, []);

  if (cart.lines.length === 0) {
    return (
      <div className={s.pageNoNav}>
        <TopBar title="تکمیل سفارش" onBack={() => back()} />
        <EmptyState
          art="dk-burger"
          title="سبد خرید شما خالی است"
          text="برای ثبت سفارش ابتدا غذایی به سبد اضافه کنید."
          action={<Button onClick={() => resetTo('restaurants')}>رفتن به رستوران‌ها</Button>}
        />
      </div>
    );
  }

  const pickup = type === 'PICKUP';
  const choices = fulfillmentChoices(need ? last : quote, need);
  const methods = (quote?.payMethods ?? ['online']) as PayMethod[];
  const cashAllowed = methods.includes('cash') && !cashOff;
  const pay: PayMethod = cashAllowed && method === 'cash' ? 'cash' : 'online';
  const askContact = mode === 'other' || needsSelfContact(type, account);
  const phoneErr = askContact && phone && !isValidPhone(phone) ? 'شماره موبایل معتبر نیست' : undefined;
  const recipient = recipientFor(type, mode, { name, phone }, account);
  // No minimum order (owner decision D-89): only unavailable foods block the order.
  const blocked = unavailableFoods(quote).size > 0;
  const quoteFits = !!quote && (quote.fulfillmentType ?? 'DELIVERY') === type;
  const canSubmit =
    (pickup || !!address) &&
    quoteFits &&
    fulfillmentAvailable(quote, type) &&
    !loading &&
    !error &&
    !blocked &&
    !!recipient &&
    !busy;

  const pick = (t: typeof type) => {
    setChanged(null);
    choose(restaurantId, t);
  };

  const submit = async () => {
    if (!recipient || (!pickup && !address?.id)) return;
    const draft = toDraft(cart, {
      fulfillmentType: type,
      addressId: pickup ? '' : (address?.id ?? ''),
      payMethod: pay,
      recipient,
      quoteId: quote?.quoteId,
    });
    const sig = JSON.stringify(draft);
    if (idem.current?.draft !== sig) idem.current = { draft: sig, key: newKey() };
    setBusy(true);
    try {
      const {
        data,
        error: err,
        response,
      } = await api.POST('/orders', {
        params: { header: { 'Idempotency-Key': idem.current.key } },
        body: draft,
      });
      if (err !== undefined || !data?.order) {
        const fresh = changedQuote(err);
        const code = (err as { code?: string; message?: string } | undefined)?.code;
        if (response.status === 409 && fresh) {
          // The restaurant's method/fee/range moved since this quote (D-207): show it, confirm again.
          setChanged(fresh);
          idem.current = null;
          retry();
        } else if (response.status === 409) {
          toast(PRICE_CHANGED_TEXT, 'error');
          idem.current = null;
          retry();
        } else if (response.status === 422 && code === 'CASH_NOT_ALLOWED') {
          setCashOff((err as { message?: string }).message || 'پرداخت نقدی برای این سفارش ممکن نیست');
          setMethod('online');
        } else if (
          response.status === 422 &&
          (code === 'OUT_OF_DELIVERY_RANGE' || code === 'DELIVERY_UNAVAILABLE')
        ) {
          toast((err as { message?: string }).message || 'ارسال برای این سفارش ممکن نیست', 'error');
          retry();
        } else toast('ثبت سفارش انجام نشد. دوباره تلاش کنید.', 'error');
        return;
      }
      setChanged(null);
      const o = data.order;
      if (pay === 'cash') {
        const total = String(o.totals?.total ?? quote?.total ?? 0);
        cart.clear();
        resetTo('home');
        push('paid', {
          orderId: o.id ?? '',
          number: o.number ?? '',
          method: 'cash',
          total,
          fulfillment: o.fulfillmentType ?? 'DELIVERY',
          provider: o.deliveryProvider ?? '',
        });
      } else {
        push('gateway', { orderId: o.id ?? '', url: data.payment?.redirectUrl ?? '' });
      }
    } catch {
      toast('ثبت سفارش انجام نشد. دوباره تلاش کنید.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const total = quote?.total ?? 0;
  return (
    <div className={s.pageNoNav}>
      <TopBar title="تکمیل سفارش" onBack={() => back()} />
      <div className={s.body}>
        <section aria-labelledby="co-method" className={c.block}>
          <h2 id="co-method" className={c.h}>
            روش تحویل
          </h2>
          {choices.length ? (
            <div role="radiogroup" aria-labelledby="co-method" className={c.choices}>
              {choices.map((ch) => (
                <SelectCard
                  key={ch.type}
                  radio
                  title={ch.title}
                  sub={ch.sub}
                  icon={ch.type === 'PICKUP' ? ICONS.bag : ICONS.pin}
                  selected={type === ch.type}
                  disabled={!ch.available}
                  onPick={() => pick(ch.type)}
                />
              ))}
            </div>
          ) : error ? null : (
            <div className={s.quoting} role="status" aria-label="در حال بارگذاری روش‌های تحویل" />
          )}
        </section>

        <section aria-labelledby="co-recipient" className={c.block}>
          <h2 id="co-recipient" className={c.h}>
            گیرنده
          </h2>
          <div role="radiogroup" aria-labelledby="co-recipient" className={c.choices}>
            <SelectCard
              radio
              title="برای خودم"
              icon={ICONS.user}
              selected={mode === 'self'}
              onPick={() => setMode('self')}
            />
            <SelectCard
              radio
              title="برای شخص دیگر"
              icon={ICONS.user}
              selected={mode === 'other'}
              onPick={() => setMode('other')}
            />
          </div>
          {askContact ? (
            <div className={c.fields}>
              <TextField label="نام گیرنده" value={name} onChange={setName} autoComplete="name" />
              <TextField
                label="موبایل گیرنده"
                value={phone}
                onChange={setPhone}
                numeric
                maxDigits={11}
                autoComplete="tel"
                error={phoneErr}
              />
            </div>
          ) : null}
        </section>

        {pickup ? (
          <section aria-labelledby="co-pickup" className={c.block}>
            <h2 id="co-pickup" className={c.h}>
              آدرس رستوران
            </h2>
            {quoteFits && quote?.pickup?.address ? (
              <PickupPlace address={quote.pickup.address} location={quote.pickup.location} />
            ) : need ? (
              <p className={s.hint}>{NEED_TEXT[need]}</p>
            ) : (
              <div className={s.quoting} role="status" aria-label="در حال بارگذاری آدرس رستوران" />
            )}
          </section>
        ) : (
          <section aria-labelledby="co-address" className={c.block}>
            <h2 id="co-address" className={c.h}>
              آدرس تحویل
            </h2>
            {address ? (
              <SelectCard
                title={address.title ?? ''}
                sub={address.fullText}
                icon={ICONS.pin}
                selected
                actionLabel="تغییر"
                onAction={() => openOverlay({ kind: 'address' })}
              />
            ) : addresses.loaded ? (
              <div className={c.empty}>
                <p>هنوز آدرسی ثبت نکرده‌اید</p>
                <Button variant="secondary" onClick={() => push('addaddr')}>
                  افزودن آدرس
                </Button>
              </div>
            ) : (
              <div className={s.quoting} role="status" aria-label="در حال بارگذاری آدرس‌ها" />
            )}
          </section>
        )}

        <section aria-labelledby="co-time" className={c.block}>
          <h2 id="co-time" className={c.h}>
            {pickup ? 'زمان آماده شدن' : 'زمان تحویل'}
          </h2>
          <p className={c.info}>{etaText(quoteFits ? quote : null, type, toFaDigits)}</p>
        </section>

        <section aria-labelledby="co-pay" className={c.block}>
          <h2 id="co-pay" className={c.h}>
            روش پرداخت
          </h2>
          <div role="radiogroup" aria-labelledby="co-pay" className={c.choices}>
            <SelectCard
              radio
              title="پرداخت آنلاین"
              sub="درگاه امن بانکی"
              icon={ICONS.card}
              selected={pay === 'online'}
              onPick={() => setMethod('online')}
            />
            {methods.includes('cash') || cashOff ? (
              <SelectCard
                radio
                title={cashLabel(type)}
                sub={cashOff ?? cashHint(type)}
                icon={ICONS.wallet}
                selected={pay === 'cash'}
                disabled={!cashAllowed}
                onPick={() => setMethod('cash')}
              />
            ) : null}
          </div>
        </section>

        <section aria-labelledby="co-sum" className={c.block}>
          <h2 id="co-sum" className={c.h}>
            خلاصه‌ی سفارش
          </h2>
          <ul className={c.lines}>
            {cart.lines.map((l) => (
              <li key={l.lineId}>
                <span>
                  {toFaDigits(l.qty)}× {l.title}
                  {l.options.length ? <small> ({l.options.map((o) => o.title).join('، ')})</small> : null}
                </span>
                <span>{formatMoney(l.unitPrice * l.qty)}</span>
              </li>
            ))}
          </ul>
          {cart.note.trim() ? <p className={c.note}>یادداشت: {cart.note.trim()}</p> : null}
          {quote ? (
            <PriceSummary
              rows={summaryRows(quote)}
              totalLabel="مبلغ قابل پرداخت"
              totalValue={formatMoney(total)}
            />
          ) : null}
        </section>
        {need ? <p className={s.hint}>{NEED_TEXT[need]}</p> : null}
        {error ? (
          <div className={s.alert} role="alert">
            محاسبه‌ی قیمت انجام نشد.
            <button type="button" onClick={retry}>
              تلاش دوباره
            </button>
          </div>
        ) : null}
        {blocked ? (
          <p className={s.alert} role="status">
            سبد شما تغییر کرده است؛ به سبد خرید برگردید.
          </p>
        ) : null}
        {changed ? (
          <div className={c.changed} role="alert">
            <strong>{FULFILLMENT_CHANGED_TEXT}</strong>
            <span>
              روش تحویل: {fulfillmentTitle(changed.fulfillmentType ?? type, changed.deliveryProvider)}
            </span>
            <span>مبلغ قابل پرداخت: {formatMoney(changed.total ?? 0)}</span>
            <span>برای ثبت سفارش دوباره تأیید کنید.</span>
          </div>
        ) : null}
      </div>
      <div className={s.dockNoNav}>
        <Button size="lg" block disabled={!canSubmit} onClick={() => void submit()}>
          {changed ? 'تأیید و ثبت سفارش' : pay === 'cash' ? 'ثبت سفارش' : 'ثبت سفارش و پرداخت'}
          {quote ? ` · ${formatMoney(total)}` : ''}
        </Button>
      </div>
    </div>
  );
}
