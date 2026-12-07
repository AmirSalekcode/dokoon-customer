import { useEffect, useState } from 'react';
import { unwrap } from '@/api/useApi';
import { Button } from '@/components/base/Button';
import { Art } from '@/components/primitives/Art';
import { toast } from '@/ui/toast';
import { siteApi } from '../../auth/session';
import { usePendingPayment } from '../../checkout/pendingPayment';
import { AsyncView } from '../../components/AsyncView/AsyncView';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { useSiteQuery } from '../../lib/useSiteQuery';
import { paymentOutcome } from '../../payment/outcome';
import { useSiteOrder } from '../../payment/useOrder';
import { go, replace, useRouter } from '../../router/router';
import s from './payment.module.css';

/**
 * `/orders/:id/payfail` (KAN-154, screen-specs §3 payfail): the cart is kept. «تلاش دوباره» asks the server
 * for a new attempt on the same order; cash only when the restaurant allows it (back to checkout with cash
 * chosen); or back to the cart. If the server says the order is paid after all, the paid page opens.
 */
export default function PayFailPage() {
  const id = useRouter((st) => st.match?.params.id ?? '');
  const order = useSiteOrder(id);
  const restaurantId = order.status === 'success' ? (order.data.restaurant?.id ?? '') : '';
  const rest = useSiteQuery(
    async () =>
      restaurantId
        ? unwrap(siteApi().GET('/restaurants/{id}', { params: { path: { id: restaurantId } } }))
        : null,
    [restaurantId],
  );
  const allowCash = rest.status === 'success' && !!rest.data?.allowCash;
  const outcome = order.status === 'success' ? paymentOutcome(order.data) : null;
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (outcome === 'paid' || outcome === 'cash') replace('paid', { id });
  }, [outcome, id]);

  const retry = async () => {
    setBusy(true);
    try {
      const { data } = await siteApi().POST('/orders/{id}/payment/retry', { params: { path: { id } } });
      if (!data?.redirectUrl) throw new Error('no payment');
      usePendingPayment.getState().set({ orderId: id, redirectUrl: data.redirectUrl });
      replace('gateway', {}, { order: id });
    } catch {
      toast('شروع دوباره‌ی پرداخت ممکن نشد. از صفحه‌ی تکمیل سفارش دوباره ثبت کنید.', 'error');
      setBusy(false);
    }
  };

  return (
    <PageContainer>
      <AsyncView loading="detail" state={order} empty={{ title: 'سفارش پیدا نشد' }}>
        {() => (
          <div className={s.page}>
            <Art src="dk-all" className={s.art} />
            <h1 className={s.h}>پرداخت ناموفق بود</h1>
            <p className={s.sub}>
              پرداخت انجام نشد. اگر مبلغی از حساب شما کسر شده، طبق قوانین درگاه به حساب شما بازمی‌گردد. سبد
              خرید شما حفظ شده است.
            </p>
            <div className={s.acts}>
              <Button size="lg" block disabled={busy} onClick={() => void retry()}>
                تلاش دوباره
              </Button>
              {allowCash ? (
                <Button
                  size="lg"
                  block
                  variant="secondary"
                  disabled={busy}
                  onClick={() => go('checkout', {}, { pay: 'cash' })}
                >
                  انتخاب پرداخت نقدی
                </Button>
              ) : null}
              <Button size="lg" block variant="ghost" disabled={busy} onClick={() => go('cart')}>
                بازگشت به سبد خرید
              </Button>
            </div>
          </div>
        )}
      </AsyncView>
    </PageContainer>
  );
}
