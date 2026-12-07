import { cartItemsTotal, useCart } from '@/cart/cart';
import { ActionBar } from '@/components/library/ActionBar';
import { CartItemRow } from '@/components/library/CartItemRow';
import { EmptyState } from '@/components/library/EmptyState';
import { PriceSummary } from '@/components/library/PriceSummary';
import { formatMoney, toFaDigits } from '@/lib/format';
import { go } from '../router/router';
import { CartRestRow } from './CartRestRow';
import s from './cartParts.module.css';

/**
 * The restaurant page's desktop «سبد خرید» column (design parity, audit §4 #5): the shared cart's
 * restaurant, its lines with +/−, the food total and the way on to the cart. Delivery and discounts are
 * the server quote's, shown on the cart page.
 */
export function CartColumn({ art, restaurantId }: { art?: string; restaurantId: string }) {
  const cart = useCart();
  if (!cart.restaurant || cart.lines.length === 0) {
    return (
      <div className={s.column}>
        <h2 className={s.colHead}>سبد خرید</h2>
        <EmptyState art="dk-all" title="سبد خرید شما خالی است" text="غذای دلخواه را اضافه کنید." level={3} />
      </div>
    );
  }
  const here = cart.restaurant.id === restaurantId;
  const total = formatMoney(cartItemsTotal(cart));
  return (
    <div className={s.column}>
      <h2 className={s.colHead}>سبد خرید</h2>
      <CartRestRow
        level={3}
        name={cart.restaurant.name}
        art={here ? art : undefined}
        onMore={() => go('restaurant', { id: cart.restaurant!.id })}
      />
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
              }}
              qtyText={toFaDigits(l.qty)}
              onInc={() => cart.inc(l.lineId)}
              onDec={() => cart.dec(l.lineId)}
            />
          </li>
        ))}
      </ul>
      <PriceSummary rows={[{ label: 'مبلغ غذاها', value: total }]} totalLabel="جمع سبد" totalValue={total} />
      <p className={s.hint}>هزینه‌ی ارسال و تخفیف در سبد خرید محاسبه می‌شود.</p>
      <ActionBar label="ادامه و تکمیل سفارش" valueText={total} onTap={() => go('cart')} />
    </div>
  );
}
