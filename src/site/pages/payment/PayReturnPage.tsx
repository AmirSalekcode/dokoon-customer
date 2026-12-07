import { useEffect, useState } from 'react';
import { useCart } from '@/cart/cart';
import { Button } from '@/components/base/Button';
import { Skeleton } from '../../components/Skeleton/Skeleton';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { SiteErrorPage } from '../../errors/SiteErrorPage';
import { paymentOutcome } from '../../payment/outcome';
import { fetchSiteOrder } from '../../payment/useOrder';
import { go, replace, useRouter } from '../../router/router';
import s from './payment.module.css';

/** The server may still be verifying with the gateway: ask a few times before saying so. */
const TRIES = 4;
const WAIT_MS = 2000;

/**
 * `/pay/return?order=:id` (KAN-154): where the gateway sends the browser back. Every other query parameter
 * (status, result, the gateway's own) is ignored: the server's order decides paid or payfail.
 */
export default function PayReturnPage() {
  const query = useRouter((st) => st.match?.query);
  const id = query?.order ?? query?.orderId ?? '';
  const [state, setState] = useState<'checking' | 'pending' | 'error'>('checking');
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!id) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = async (left: number) => {
      try {
        const outcome = paymentOutcome(await fetchSiteOrder(id));
        if (!alive) return;
        if (outcome === 'paid' || outcome === 'cash') {
          useCart.getState().clear();
          replace('paid', { id });
        } else if (outcome === 'failed') replace('payfail', { id });
        else if (left > 1) timer = setTimeout(() => void check(left - 1), WAIT_MS);
        else setState('pending');
      } catch {
        if (alive) setState('error');
      }
    };
    void check(TRIES);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [id, round]);

  if (!id)
    return (
      <PageContainer>
        <SiteErrorPage kind="e404" />
      </PageContainer>
    );
  return (
    <PageContainer>
      <div className={s.page}>
        {state === 'checking' ? (
          <>
            <h1 className={s.h}>در حال بررسی پرداخت…</h1>
            <Skeleton variant="detail" inset={false} />
          </>
        ) : (
          <>
            <h1 className={s.h}>
              {state === 'pending' ? 'پرداخت هنوز تأیید نشده است' : 'بررسی پرداخت انجام نشد'}
            </h1>
            <p className={s.sub}>
              {state === 'pending'
                ? 'نتیجه‌ی پرداخت هنوز از بانک نرسیده است. چند لحظه‌ی دیگر دوباره بررسی کنید.'
                : 'اتصال برقرار نشد. دوباره تلاش کنید.'}
            </p>
            <div className={s.acts}>
              <Button
                size="lg"
                block
                onClick={() => {
                  setState('checking');
                  setRound((n) => n + 1);
                }}
              >
                بررسی دوباره
              </Button>
              <Button size="lg" block variant="secondary" onClick={() => go('orders')}>
                سفارش‌های من
              </Button>
            </div>
          </>
        )}
      </div>
    </PageContainer>
  );
}
