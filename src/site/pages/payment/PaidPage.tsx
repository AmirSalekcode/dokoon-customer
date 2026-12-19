import { useEffect } from 'react';
import { Button } from '@/components/base/Button';
import { Art } from '@/components/primitives/Art';
import { cashDueLabel } from '@/features/checkoutModel';
import { orderMethodTitle } from '@/features/orderStatus';
import { formatMoney, toFaDigits } from '@/lib/format';
import { AsyncView } from '../../components/AsyncView/AsyncView';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { paymentOutcome } from '../../payment/outcome';
import { useSiteOrder } from '../../payment/useOrder';
import { go, replace, useRouter } from '../../router/router';
import s from './payment.module.css';

/**
 * `/orders/:id/paid` (KAN-154, screen-specs §3 paid): the order is placed. What it says comes from the
 * server's order only; an online order the server has not confirmed is never shown as paid.
 */
export default function PaidPage() {
  const id = useRouter((st) => st.match?.params.id ?? '');
  const order = useSiteOrder(id);
  const outcome = order.status === 'success' ? paymentOutcome(order.data) : null;

  useEffect(() => {
    if (outcome === 'failed') replace('payfail', { id });
  }, [outcome, id]);

  return (
    <PageContainer>
      <AsyncView loading="detail" state={order} empty={{ title: 'سفارش پیدا نشد' }}>
        {(o) => (
          <div className={s.page}>
            <Art src="dk-mix" className={s.art} />
            {outcome === 'pending' ? (
              <>
                <h1 className={s.h}>پرداخت هنوز تأیید نشده است</h1>
                <p className={s.sub}>
                  پرداخت این سفارش هنوز تأیید نشده است. اگر مبلغی کم شده باشد، تا چند دقیقه‌ی دیگر وضعیت
                  به‌روز می‌شود.
                </p>
                <div className={s.acts}>
                  <Button size="lg" block onClick={order.reload}>
                    بررسی دوباره
                  </Button>
                  <Button size="lg" block variant="secondary" onClick={() => go('orders')}>
                    سفارش‌های من
                  </Button>
                </div>
              </>
            ) : (
              <>
                <h1 className={s.h}>سفارش شما ثبت شد</h1>
                {o.number ? <p className={s.num}>شماره‌ی سفارش: {toFaDigits(o.number)}</p> : null}
                <p className={s.sub}>روش تحویل: {orderMethodTitle(o)}</p>
                {outcome === 'cash' ? (
                  <p className={s.box}>
                    {cashDueLabel(o.fulfillmentType ?? 'DELIVERY')}: {formatMoney(o.totals?.total ?? 0)}
                  </p>
                ) : (
                  <p className={`${s.box} ${s.ok}`}>پرداخت موفق</p>
                )}
                <p className={s.sub}>
                  رستوران سفارش را بررسی می‌کند؛ وضعیت را می‌توانید لحظه‌به‌لحظه دنبال کنید.
                </p>
                <div className={s.acts}>
                  <Button size="lg" block onClick={() => go('track', { id })}>
                    پیگیری سفارش
                  </Button>
                  <Button size="lg" block variant="secondary" onClick={() => go('home')}>
                    بازگشت به خانه
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </AsyncView>
    </PageContainer>
  );
}
