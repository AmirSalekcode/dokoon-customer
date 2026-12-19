import { useCart } from '@/cart/cart';
import { resetFulfillmentChoice } from '@/features/fulfillmentChoice';
import { toast } from '@/ui/toast';
import { siteApi } from '../auth/session';

/**
 * «سفارش مجدد» on the site (KAN-188, the customer app's `features/reorder`): `GET /orders/{id}/reorder`
 * gives the old lines with CURRENT price and availability; the available ones replace the cart. Options
 * are not restored (contract note 2). Returns whether the cart was filled. Asking before a cart of
 * another restaurant is replaced is the caller's job.
 */
export async function reorderToCart(
  orderId: string,
  restaurant: { id: string; name: string },
): Promise<boolean> {
  try {
    const { data, error } = await siteApi().GET('/orders/{id}/reorder', {
      params: { path: { id: orderId } },
    });
    if (error !== undefined || !data) throw new Error('reorder');
    const all = data.lines ?? [];
    const lines = all.filter((l) => l.available !== false && l.foodId);
    if (lines.length === 0) {
      toast('غذاهای این سفارش دیگر موجود نیستند.', 'error');
      return false;
    }
    const cart = useCart.getState();
    cart.clear();
    // The method is the restaurant's CURRENT one, decided again at checkout (KAN-264).
    resetFulfillmentChoice(restaurant.id);
    for (const l of lines)
      useCart.getState().add(restaurant, {
        foodId: l.foodId!,
        title: l.title ?? '',
        unitPrice: l.unitPrice ?? 0,
        qty: l.qty ?? 1,
        options: [],
      });
    if (lines.length < all.length) toast('برخی غذاها دیگر موجود نیستند و اضافه نشدند.');
    return true;
  } catch {
    toast('سفارش مجدد انجام نشد. دوباره تلاش کنید.', 'error');
    return false;
  }
}
