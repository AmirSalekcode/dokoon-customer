import { useEffect, useState } from 'react';
import { useCart } from '@/cart/cart';
import { unwrap } from '@/api/useApi';
import { Button } from '@/components/base/Button';
import { ActionBar } from '@/components/library/ActionBar';
import { CartItemRow } from '@/components/library/CartItemRow';
import { EmptyState } from '@/components/library/EmptyState';
import { PriceSummary } from '@/components/library/PriceSummary';
import { PromoCodeInput } from '@/components/library/PromoCodeInput';
import { NEED_TEXT, promoText, summaryRows, unavailableFoods } from '@/features/checkoutModel';
import { formatMoney, toFaDigits } from '@/lib/format';
import { loadSession, siteApi, useSiteSession } from '../../auth/session';
import { selectedSiteAddress, useSiteAddresses } from '../../addresses/useSiteAddresses';
import { CartRestRow } from '../../cart/CartRestRow';
import { useSiteQuery } from '../../lib/useSiteQuery';
import { NOTE_MAX } from '../../validation/order';
import { cartBlock, cartTotal } from '../../cart/cartModel';
import { useSiteQuote } from '../../cart/useSiteQuote';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { SiteConfirm } from '../../overlay/SiteConfirm';
import { useOverlay } from '../../overlay/useOverlay';
import { closeOverlay, go, openOverlay } from '../../router/router';
import s from './CartPage.module.css';

/**
 * `/cart` (KAN-151, screen-specs §3 cart): the shared cart's lines, the one cart note, the promo code and,
 * the server's quote (a guest's has no address yet). One column on a phone, lines + summary from 1200px.
 * Design parity (KAN-186): restaurant row with picture (no minimum order, D-151), the design's section headings
 * and the bottom action bar.
 * No minimum order (D-151); only unavailable foods block «ادامه». A guest goes to the login first.
 */
export default function CartPage() {
  const cart = useCart();
  const session = useSiteSession((st) => st.customer);
  const signedIn = session === 'in';
  // A guest is quoted too; only wait until it is known which of the two this is.
  const address = useSiteAddresses(selectedSiteAddress);
  const { quote, error, loading, need, retry } = useSiteQuote({
    addressId: signedIn ? (address?.id ?? '') : '',
    enabled: session !== 'unknown',
  });
  const [code, setCode] = useState(cart.promoCode);
  const { overlay } = useOverlay();
  const restId = cart.restaurant?.id ?? '';
  // The row's picture; the row shows the cart's name until (or if) this fails.
  const rest = useSiteQuery(
    () =>
      restId
        ? unwrap(siteApi().GET('/restaurants/{id}', { params: { path: { id: restId } } }))
        : Promise.resolve(null),
    [restId],
  );
  const restData = rest.status === 'success' ? rest.data : null;

  useEffect(() => {
    void loadSession('customer');
  }, []);

  useEffect(() => {
    if (signedIn && !useSiteAddresses.getState().loaded) void useSiteAddresses.getState().load();
  }, [signedIn]);

  if (cart.lines.length === 0) {
    return (
      <PageContainer className={s.page}>
        <h1 className={s.title}>سبد خرید</h1>
        <EmptyState
          art="dk-burger"
          title="سبد خرید شما خالی است"
          text="از رستوران‌ها غذای دلخواه خود را انتخاب کنید."
          action={<Button onClick={() => go('restaurants')}>دیدن رستوران‌ها</Button>}
        />
      </PageContainer>
    );
  }

  const off = unavailableFoods(quote);
  const blocked = cartBlock(quote);
  // A guest can go on (to the login) without waiting for the quote, and a customer without an address goes on
  // to choose one; otherwise wait for a clean quote.
  const canGo = !blocked && (!signedIn || !!need || (!!quote && !loading && !error));
  const promo = quote?.promo;
  const promoShown = !!cart.promoCode && !!promo && promo.status !== 'none';
  const removing = overlay?.kind === 'delconfirm' ? cart.lines.find((l) => l.lineId === overlay.value) : null;

  return (
    <PageContainer className={s.page}>
      <h1 className={s.title}>سبد خرید</h1>
      <div className={s.layout}>
        <div className={s.main}>
          <CartRestRow
            name={cart.restaurant?.name ?? ''}
            art={restData?.coverUrl}
            onMore={() => cart.restaurant && go('restaurant', { id: cart.restaurant.id })}
          />
          {/* The shared CartItemRow names its food with an h4. */}
          <h3 className="visually-hidden">غذاهای سبد</h3>
          <ul className={s.lines} aria-label="غذاهای سبد">
            {cart.lines.map((l) => (
              <li key={l.lineId}>
                <CartItemRow
                  item={{
                    name: l.title,
                    art: l.imageUrl,
                    optionsText: l.options.map((o) => o.title).join('، '),
                    total: l.unitPrice * l.qty,
                    oldTotal: l.oldUnitPrice ? l.oldUnitPrice * l.qty : undefined,
                    unavailable: off.has(l.foodId),
                  }}
                  qtyText={toFaDigits(l.qty)}
                  onInc={() => cart.inc(l.lineId)}
                  onDec={() => (l.qty > 1 ? cart.dec(l.lineId) : openOverlay('delconfirm', l.lineId))}
                />
              </li>
            ))}
          </ul>
          <h2 className={s.h}>
            <label htmlFor="cart-note">یادداشت برای رستوران</label>
          </h2>
          <textarea
            id="cart-note"
            className={s.note}
            maxLength={NOTE_MAX}
            placeholder="مثلاً: بدون پیاز، لطفاً کیسه‌ی جدا"
            value={cart.note}
            onChange={(e) => cart.setNote(e.target.value)}
          />
        </div>
        <aside className={s.side} aria-label="خلاصه‌ی سفارش">
          <h2 className={s.h}>کد تخفیف</h2>
          <PromoCodeInput
            value={code}
            status={promoShown ? (promo?.status === 'ok' ? 'ok' : 'err') : ''}
            message={promoShown ? promoText(promo?.message) : undefined}
            busy={loading}
            onInput={setCode}
            onApply={() => cart.setPromo(code.trim())}
          />
          <h2 className={s.h}>خلاصه‌ی هزینه</h2>
          {quote ? (
            <PriceSummary
              rows={summaryRows(quote)}
              totalLabel="مبلغ قابل پرداخت"
              totalValue={formatMoney(quote.total ?? 0)}
            />
          ) : !error && !need ? (
            <div className={s.quoting} role="status" aria-label="در حال محاسبه‌ی قیمت" />
          ) : null}
          {session === 'out' ? (
            <p className={s.hint}>هزینه‌ی ارسال و تخفیف بعد از ورود و انتخاب آدرس محاسبه می‌شود.</p>
          ) : null}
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
              {blocked}
            </p>
          ) : null}
          <div className={s.dock}>
            <ActionBar
              label="ادامه و تکمیل سفارش"
              valueText={formatMoney(cartTotal(cart.lines, quote))}
              disabled={!canGo}
              onTap={() => go('checkout')}
            />
          </div>
        </aside>
      </div>
      {removing ? (
        <SiteConfirm
          title="حذف از سبد؟"
          text={`«${removing.title}» از سبد خرید حذف شود؟`}
          confirmLabel="حذف"
          danger
          onConfirm={() => {
            cart.remove(removing.lineId);
            closeOverlay();
          }}
          onCancel={closeOverlay}
        />
      ) : null}
    </PageContainer>
  );
}
