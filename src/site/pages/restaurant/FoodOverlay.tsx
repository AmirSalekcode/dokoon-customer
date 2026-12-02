import { useState } from 'react';
import { Sheet } from '@/components/base/Sheet';
import { unwrap } from '@/api/useApi';
import type { Restaurant } from '@/api/types';
import { useCart } from '@/cart/cart';
import { ErrorState } from '@/components/library/ErrorState';
import { FoodDetails } from '@/components/library/FoodDetails';
import { LoadingState } from '@/components/library/LoadingState';
import {
  foodDiscountVM,
  oldUnitPriceWith,
  requiredSatisfied,
  toFoodGroupsVM,
  toggleOption,
  unitPriceWith,
  visibleGroups,
  type Selection,
} from '@/features/viewmodels';
import { formatNumber, toFaDigits } from '@/lib/format';
import { toast } from '@/ui/toast';
import { siteApi } from '../../auth/session';
import { useSiteQuery } from '../../lib/useSiteQuery';
import { closeOverlay, openOverlay } from '../../router/router';

/** Most of one dish per add (same limit as the app). */
const MAX_QTY = 20;

/**
 * The food sheet (`?food=<id>`, KAN-149): option groups with their min/max, quantity, a live price and
 * «افزودن به سبد». The price shown is an estimate; the server's quote has the final word at checkout.
 */
export function FoodOverlay({ foodId, restaurant: r }: { foodId: string; restaurant: Restaurant }) {
  const [sel, setSel] = useState<Selection>({});
  const [qty, setQty] = useState(1);
  const data = useSiteQuery(() => unwrap(siteApi().GET('/foods/{id}', { params: { path: { id: foodId } } })), [foodId]);

  if (data.status !== 'success') {
    return (
      <Sheet label="جزئیات غذا" onClose={closeOverlay}>
        {data.status === 'loading' ? (
          <LoadingState variant="list" rows={2} />
        ) : (
          <ErrorState onRetry={data.reload} />
        )}
      </Sheet>
    );
  }

  const f = data.data;
  const groups = visibleGroups(f, r.allowExtras !== false);
  const orderable = r.open !== false && f.available !== false;
  const unit = unitPriceWith(f, groups, sel);
  const canAdd = orderable && requiredSatisfied(groups, sel);

  const add = () => {
    const options = groups.flatMap((g) =>
      (g.options ?? [])
        .filter((o) => sel[g.id!]?.includes(o.id!))
        .map((o) => ({ id: o.id!, title: o.title ?? '', priceDelta: o.priceDelta ?? 0 })),
    );
    const result = useCart.getState().add(
      { id: r.id!, name: r.name! },
      {
        foodId: f.id!,
        title: f.title!,
        imageUrl: f.imageUrl,
        unitPrice: unit,
        oldUnitPrice: oldUnitPriceWith(f, groups, sel),
        qty,
        options,
      },
    );
    if (result === 'needs-confirm') {
      // The sheet gives way to the question; the pending line waits in the cart store.
      openOverlay('confirm');
      return;
    }
    closeOverlay();
    toast('به سبد خرید اضافه شد', 'success');
  };

  return (
    <FoodDetails
      food={{
        name: f.title ?? '',
        restaurantName: r.name,
        art: f.imageUrl,
        price: f.price ?? 0,
        oldPrice: f.oldPrice,
        discount: foodDiscountVM(f),
        desc: f.desc,
        groups: toFoodGroupsVM(groups, sel, (g, id) => setSel((cur) => toggleOption(g, cur, id))),
        hideReviews: true,
      }}
      qtyText={toFaDigits(qty)}
      totalText={formatNumber(unit * qty)}
      canAdd={canAdd}
      ctaLabel={
        !orderable
          ? r.open === false
            ? 'رستوران بسته است'
            : 'ناموجود'
          : canAdd
            ? 'افزودن به سبد'
            : 'گزینه‌ی الزامی را انتخاب کنید'
      }
      onClose={closeOverlay}
      onInc={() => setQty((q) => Math.min(q + 1, MAX_QTY))}
      onDec={() => setQty((q) => Math.max(q - 1, 1))}
      onAdd={add}
    />
  );
}
