import { useEffect, useRef, useState } from 'react';
import type { Quote } from '@/api/types';
import { useCart } from '@/cart/cart';
import { Sheet } from '@/components/base/Sheet';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { ActionBar } from '@/components/library/ActionBar';
import { EmptyState } from '@/components/library/EmptyState';
import { FilterChip } from '@/components/library/FilterChip';
import { PickupPlace } from '@/components/library/PickupPlace';
import { PriceSummary } from '@/components/library/PriceSummary';
import { PromoCodeInput } from '@/components/library/PromoCodeInput';
import { SelectCard } from '@/components/library/SelectCard';
import { ICONS } from '@/components/primitives/Icon';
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
  promoText,
  summaryRows,
  toDraft,
  unavailableFoods,
  type FulfillmentType,
  type PayMethod,
} from '@/features/checkoutModel';
import { chosenFulfillment, useFulfillmentChoice } from '@/features/fulfillmentChoice';
import { formatMoney, isValidPhone, toFaDigits } from '@/lib/format';
import { toast } from '@/ui/toast';
import { selectedSiteAddress, useSiteAddresses } from '../../addresses/useSiteAddresses';
import { siteApi, useSiteSession } from '../../auth/session';
import { usePendingPayment } from '../../checkout/pendingPayment';
import { useSiteQuote } from '../../cart/useSiteQuote';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { useOverlay } from '../../overlay/useOverlay';
import { closeOverlay, go, openOverlay, replace, useRouter } from '../../router/router';
import s from './CheckoutPage.module.css';

const newKey = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/**
 * `/checkout` (KAN-153, screen-specs §3 checkout), the customer app's flow in a website layout: recipient,
 * address (change in a sheet, `?address=1`), the restaurant's delivery time (shown only), promo code,
 * payment and the summary. Every amount is the server quote's; cash only when the server allows it
 * (`payMethods`, from the restaurant's `allowCash`). One Idempotency-Key per draft and a lock against a
 * second click. Cash → the order's page; online → the gateway page. Design parity (KAN-186): recipient
 * chips, the design's payment texts, the note box and the bottom action bar. KAN-263 (D-207): «روش تحویل»
 * first — delivery with the restaurant's courier or pickup — exactly as in the app.
 */
export default function CheckoutPage() {
  const cart = useCart();
  const addresses = useSiteAddresses();
  const address = selectedSiteAddress(addresses);
  const account = useSiteSession((st) => st.user);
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
  } = useSiteQuote({
    addressId: address?.id ?? '',
    fulfillmentType: chosen,
    recipient: recipientFor('PICKUP', mode, { name, phone }, account),
  });
  /** 409 FULFILLMENT_CHANGED: the new quote the customer has to confirm again. */
  const [changed, setChanged] = useState<Quote | null>(null);
  /** 422 CASH_NOT_ALLOWED: the server's text; cash stays visible but disabled. */
  const [cashOff, setCashOff] = useState<string | null>(null);
  const { overlay } = useOverlay();
  // «انتخاب پرداخت نقدی» on the payfail page comes back with `?pay=cash`.
  const [method, setMethod] = useState<PayMethod>(() =>
    useRouter.getState().match?.query.pay === 'cash' ? 'cash' : 'online',
  );
  const [code, setCode] = useState(cart.promoCode);
  const [busy, setBusy] = useState(false);
  /** Set synchronously, so a second click in the same frame cannot send a second order. */
  const inFlight = useRef(false);
  /** One Idempotency-Key per draft: a retry of the same order reuses it. */
  const idem = useRef<{ draft: string; key: string } | null>(null);

  useEffect(() => {
    void useSiteAddresses.getState().load();
  }, []);

  if (cart.lines.length === 0) {
    return (
      <PageContainer className={s.page}>
        <h1 className={s.title}>تکمیل سفارش</h1>
        <EmptyState
          art="dk-burger"
          title="سبد خرید شما خالی است"
          text="برای ثبت سفارش ابتدا غذایی به سبد اضافه کنید."
          action={<Button onClick={() => go('restaurants')}>رفتن به رستوران‌ها</Button>}
          level={2}
        />
      </PageContainer>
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
  // No minimum order (D-151): only unavailable foods block the order.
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

  const pick = (t: FulfillmentType) => {
    setChanged(null);
    choose(restaurantId, t);
  };
  const promo = quote?.promo;
  const promoShown = !!cart.promoCode && !!promo && promo.status !== 'none';

  const submit = async () => {
    if (inFlight.current || !recipient || (!pickup && !address?.id)) return;
    inFlight.current = true;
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
      } = await siteApi().POST('/orders', {
        params: { header: { 'Idempotency-Key': idem.current.key } },
        body: draft,
      });
      if (err !== undefined || !data?.order?.id) {
        const fresh = changedQuote(err);
        const e = err as { code?: string; message?: string } | undefined;
        if (response.status === 409 && fresh) {
          // The restaurant's method/fee/range moved since this quote (D-207): show it, confirm again.
          setChanged(fresh);
          idem.current = null;
          retry();
        } else if (response.status === 409) {
          toast(PRICE_CHANGED_TEXT, 'error');
          idem.current = null;
          retry();
        } else if (response.status === 422 && e?.code === 'CASH_NOT_ALLOWED') {
          setCashOff(e.message || 'پرداخت نقدی برای این سفارش ممکن نیست');
          setMethod('online');
        } else if (
          response.status === 422 &&
          (e?.code === 'OUT_OF_DELIVERY_RANGE' || e?.code === 'DELIVERY_UNAVAILABLE')
        ) {
          toast(e.message || 'ارسال برای این سفارش ممکن نیست', 'error');
          retry();
        } else toast('ثبت سفارش انجام نشد. دوباره تلاش کنید.', 'error');
        return;
      }
      setChanged(null);
      const id = data.order.id;
      if (pay === 'cash') {
        cart.clear();
        replace('paid', { id });
      } else {
        usePendingPayment.getState().set({ orderId: id, redirectUrl: data.payment?.redirectUrl ?? '' });
        go('gateway', {}, { order: id });
      }
    } catch {
      toast('ثبت سفارش انجام نشد. دوباره تلاش کنید.', 'error');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const total = quote?.total ?? 0;
  return (
    <PageContainer className={s.page}>
      <h1 className={s.title}>تکمیل سفارش</h1>
      <div className={s.layout}>
        <div className={s.main}>
          <section aria-labelledby="co-method" className={s.block}>
            <h2 id="co-method" className={s.h}>
              روش تحویل
            </h2>
            {choices.length ? (
              <div role="radiogroup" aria-labelledby="co-method" className={s.choices}>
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

          <section aria-labelledby="co-recipient" className={s.block}>
            <h2 id="co-recipient" className={s.h}>
              گیرنده‌ی سفارش
            </h2>
            <div role="group" aria-labelledby="co-recipient" className={s.chips}>
              <FilterChip label="برای خودم" selected={mode === 'self'} onPick={() => setMode('self')} />
              <FilterChip label="برای شخص دیگر" selected={mode === 'other'} onPick={() => setMode('other')} />
            </div>
            {askContact ? (
              <div className={s.fields}>
                <TextField
                  label="نام و نام خانوادگی گیرنده"
                  value={name}
                  onChange={setName}
                  autoComplete="name"
                />
                <TextField
                  label="شماره‌ی تماس"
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
            <section aria-labelledby="co-pickup" className={s.block}>
              <h2 id="co-pickup" className={s.h}>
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
            <section aria-labelledby="co-address" className={s.block}>
              <h2 id="co-address" className={s.h}>
                آدرس تحویل
              </h2>
              {address ? (
                <SelectCard
                  title={address.title ?? ''}
                  sub={address.fullText}
                  icon={ICONS.pin}
                  selected
                  actionLabel="تغییر"
                  onAction={() => openOverlay('address')}
                />
              ) : addresses.loaded ? (
                <div className={s.empty}>
                  <p>هنوز آدرسی ثبت نکرده‌اید</p>
                  <Button variant="secondary" onClick={() => go('addaddr')}>
                    افزودن آدرس
                  </Button>
                </div>
              ) : (
                <div className={s.quoting} role="status" aria-label="در حال بارگذاری آدرس‌ها" />
              )}
            </section>
          )}

          <section aria-labelledby="co-time" className={s.block}>
            <h2 id="co-time" className={s.h}>
              {pickup ? 'زمان آماده شدن' : 'زمان تحویل'}
            </h2>
            <p className={s.info}>{etaText(quoteFits ? quote : null, type, toFaDigits)}</p>
          </section>

          <section aria-labelledby="co-pay" className={s.block}>
            <h2 id="co-pay" className={s.h}>
              روش پرداخت
            </h2>
            <div role="radiogroup" aria-labelledby="co-pay" className={s.choices}>
              <SelectCard
                radio
                title="پرداخت آنلاین"
                sub="پرداخت امن از طریق درگاه بانکی"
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
        </div>

        <aside className={s.side} aria-labelledby="co-sum">
          <h2 id="co-sum" className={s.h}>
            خلاصه‌ی سفارش
          </h2>
          <ul className={s.lines}>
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
          {cart.note.trim() ? (
            <div className={s.note}>
              <small>یادداشت شما برای رستوران</small>
              <p>{cart.note.trim()}</p>
            </div>
          ) : null}
          <PromoCodeInput
            value={code}
            status={promoShown ? (promo?.status === 'ok' ? 'ok' : 'err') : ''}
            message={promoShown ? promoText(promo?.message) : undefined}
            busy={loading}
            onInput={setCode}
            onApply={() => cart.setPromo(code.trim())}
          />
          {cart.promoCode ? (
            <button
              type="button"
              className={s.link}
              onClick={() => {
                setCode('');
                cart.setPromo('');
              }}
            >
              حذف کد تخفیف
            </button>
          ) : null}
          {need ? <p className={s.hint}>{NEED_TEXT[need]}</p> : null}
          {quote ? (
            <PriceSummary
              rows={summaryRows(quote)}
              totalLabel="مبلغ قابل پرداخت"
              totalValue={formatMoney(total)}
            />
          ) : !error && !need ? (
            <div className={s.quoting} role="status" aria-label="در حال محاسبه‌ی قیمت" />
          ) : null}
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
            <div className={s.changed} role="alert">
              <strong>{FULFILLMENT_CHANGED_TEXT}</strong>
              <span>
                روش تحویل: {fulfillmentTitle(changed.fulfillmentType ?? type, changed.deliveryProvider)}
              </span>
              <span>مبلغ قابل پرداخت: {formatMoney(changed.total ?? 0)}</span>
              <span>برای ثبت سفارش دوباره تأیید کنید.</span>
            </div>
          ) : null}
          <div className={s.dock}>
            <ActionBar
              label={changed ? 'تأیید و ثبت سفارش' : pay === 'cash' ? 'ثبت سفارش' : 'ثبت سفارش و پرداخت'}
              valueText={quote ? formatMoney(total) : undefined}
              disabled={!canSubmit}
              onTap={() => void submit()}
            />
          </div>
        </aside>
      </div>

      {overlay?.kind === 'address' ? (
        <Sheet label="انتخاب آدرس" onClose={closeOverlay}>
          <div className={s.sheet}>
            <h2 className={s.h}>انتخاب آدرس</h2>
            <div role="radiogroup" aria-label="آدرس‌های من" className={s.choices}>
              {addresses.list.map((a) => (
                <SelectCard
                  key={a.id}
                  radio
                  title={a.title ?? ''}
                  sub={a.fullText}
                  icon={a.title === 'محل کار' ? ICONS.bag : ICONS.home}
                  selected={a.id === addresses.selectedId}
                  onPick={() => {
                    if (a.id) addresses.select(a.id);
                    closeOverlay();
                  }}
                />
              ))}
            </div>
            <Button variant="secondary" block onClick={() => go('addaddr')}>
              افزودن آدرس جدید
            </Button>
          </div>
        </Sheet>
      ) : null}
    </PageContainer>
  );
}
