import { useCart } from '@/cart/cart';
import { toast } from '@/ui/toast';
import { SiteConfirm } from '../../overlay/SiteConfirm';
import { closeOverlay } from '../../router/router';

/** «سبد خرید قبلی خالی شود؟» — shown when a food of another restaurant is added (CLAUDE.md rule 5). */
export function CartReplaceDialog() {
  const cart = useCart();
  const pending = cart.pending;
  if (!pending) {
    // Nothing waits (a reload, or the link was opened directly): there is nothing to confirm.
    queueMicrotask(closeOverlay);
    return null;
  }
  return (
    <SiteConfirm
      title="سبد خرید قبلی خالی شود؟"
      text={`سبد شما مربوط به «${cart.restaurant?.name ?? ''}» است. با افزودن از «${pending.restaurant.name}»، سبد قبلی خالی می‌شود.`}
      confirmLabel="خالی کردن سبد و ادامه"
      onConfirm={() => {
        cart.confirmReplace();
        closeOverlay();
        toast('به سبد خرید اضافه شد', 'success');
      }}
      onCancel={() => {
        cart.cancelPending();
        closeOverlay();
      }}
    />
  );
}
