import { useEffect, useState } from 'react';
import { useCart } from '@/cart/cart';
import { Button } from '@/components/base/Button';
import { CartItemRow } from '@/components/library/CartItemRow';
import { EmptyState } from '@/components/library/EmptyState';
import { PriceSummary } from '@/components/library/PriceSummary';
import { PromoCodeInput } from '@/components/library/PromoCodeInput';
import { summaryRows, unavailableFoods } from '@/features/checkoutModel';
import { formatMoney, toFaDigits } from '@/lib/format';
import { loadSession, useSiteSession } from '../../auth/session';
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
 * for a signed-in customer, the server's quote. One column on a phone, lines + summary from 1200px.
 * No minimum order (D-151); only unavailable foods block «ادامه». A guest goes to the login first.
 */
export default function CartPage() {
  const cart = useCart();
  const signedIn = useSiteSession((st) => st.customer === 'in');
  const { quote, error, loading, retry } = useSiteQuote({ enabled: signedIn });
  const [code, setCode] = useState(cart.promoCode);
  const { overlay } = useOverlay();

  useEffect(() => {
    void loadSession('customer');
  }, []);

  if (cart.lines.length === 0) {
    return (
      <PageContainer className={s.page}>
        <h1 className={s.title}>سبد خرید</h1>
        <EmptyState
          art="dk-burger"
          title="سبد خرید شما خالی است"
          text="از رستوران‌های شهر غذای دلخواهتان را اضافه کنید."
          action={<Button onClick={() => go('restaurants')}>رفتن به رستوران‌ها</Button>}
        />
      </PageContainer>
    );
  }

  const off = unavailableFoods(quote);
  const blocked = cartBlock(quote);
  // A guest can always go on (to the login); a customer waits for a clean quote.
  const canGo = !signedIn || (!!quote && !loading && !error && !blocked);
  const promo = quote?.promo;
  const promoShown = !!cart.promoCode && !!promo && promo.status !== 'none';
  const removing = overlay?.kind === 'delconfirm' ? cart.lines.find((l) => l.lineId === overlay.value) : null;

  return (
    <PageContainer className={s.page}>
      <h1 className={s.title}>سبد خرید</h1>
      <div className={s.layout}>
        <div className={s.main}>
          <div className={s.rest}>
            <div>
              <small>سفارش از</small>
              <h2>{cart.restaurant?.name}</h2>
            </div>
            <button
              type="button"
              className={s.more}
              onClick={() => cart.restaurant && go('restaurant', { id: cart.restaurant.id })}
            >
              افزودن غذا
            </button>
          </div>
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
          <label htmlFor="cart-note" className={s.label}>
            یادداشت برای رستوران
          </label>
          <textarea
            id="cart-note"
            className={s.note}
            maxLength={NOTE_MAX}
            placeholder="مثلاً: بدون پیاز (اختیاری)"
            value={cart.note}
            onChange={(e) => cart.setNote(e.target.value)}
          />
        </div>
        <aside className={s.side} aria-label="خلاصه‌ی سفارش">
          <PromoCodeInput
            value={code}
            status={promoShown ? (promo?.status === 'ok' ? 'ok' : 'err') : ''}
            message={promoShown ? promo?.message : undefined}
            busy={loading}
            onInput={setCode}
            onApply={() => cart.setPromo(code.trim())}
          />
          {quote ? (
            <PriceSummary
              rows={summaryRows(quote)}
              totalLabel="مبلغ قابل پرداخت"
              totalValue={formatMoney(quote.total ?? 0)}
            />
          ) : signedIn && !error ? (
            <div className={s.quoting} role="status" aria-label="در حال محاسبه‌ی قیمت" />
          ) : !signedIn ? (
            <p className={s.hint}>هزینه‌ی ارسال و تخفیف بعد از ورود و انتخاب آدرس محاسبه می‌شود.</p>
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
              {blocked}
            </p>
          ) : null}
          <div className={s.dock}>
            <Button size="lg" block disabled={!canGo} onClick={() => go('checkout')}>
              ادامه و تکمیل سفارش · {formatMoney(cartTotal(cart.lines, quote))}
            </Button>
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
