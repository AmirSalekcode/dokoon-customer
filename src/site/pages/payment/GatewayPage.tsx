import { lazy, Suspense, useEffect, useState } from 'react';
import { Button } from '@/components/base/Button';
import { Skeleton } from '../../components/Skeleton/Skeleton';
import { siteApi } from '../../auth/session';
import { usePendingPayment } from '../../checkout/pendingPayment';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { siteConfig } from '../../config/site';
import { createRedirectPayment, GatewayNotAllowedError } from '../../payment/gateway';
import { go, useRouter } from '../../router/router';
import s from './payment.module.css';

/**
 * The mock API's gateway (`mock-gateway://…`) is a simulator page in mock and dev builds only; the literal
 * condition lets the production build drop it (as with the demo data, KAN-128).
 */
const MockGateway =
  import.meta.env.DEV || import.meta.env.MODE === 'mock'
    ? lazy(() => import('../../payment/MockGateway'))
    : null;

type State =
  { kind: 'leaving' } | { kind: 'mock'; orderId: string } | { kind: 'refused' } | { kind: 'error' };

/**
 * `/pay/gateway?order=:id` (KAN-154): leaves for the bank with a full redirect. The URL is the one the server
 * returned with the order (kept in memory) or, after a reload, a fresh attempt from the server. A URL that
 * is not https on an allowed payment host (`siteConfig.paymentHosts`) is refused: no redirect.
 */
export default function GatewayPage() {
  const orderId = useRouter((st) => st.match?.query.order ?? '');
  const [state, setState] = useState<State>({ kind: 'leaving' });
  const [round, setRound] = useState(0);

  useEffect(() => {
    let alive = true;
    const start = async () => {
      const kept = usePendingPayment.getState().pending;
      let url = kept?.orderId === orderId ? kept.redirectUrl : '';
      usePendingPayment.getState().clear();
      if (!url) {
        const { data } = await siteApi().POST('/orders/{id}/payment/retry', {
          params: { path: { id: orderId } },
        });
        url = data?.redirectUrl ?? '';
      }
      if (!alive) return;
      if (MockGateway && url === `mock-gateway://${orderId}`) return setState({ kind: 'mock', orderId });
      await createRedirectPayment(siteConfig.paymentHosts ?? []).open({ redirectUrl: url });
    };
    start().catch(
      (err: unknown) =>
        alive && setState({ kind: err instanceof GatewayNotAllowedError ? 'refused' : 'error' }),
    );
    return () => {
      alive = false;
    };
  }, [orderId, round]);

  if (state.kind === 'mock' && MockGateway)
    return (
      <Suspense fallback={<Skeleton variant="detail" inset={false} />}>
        <MockGateway orderId={state.orderId} />
      </Suspense>
    );
  return (
    <PageContainer>
      <div className={s.page}>
        {state.kind === 'leaving' ? (
          <>
            <h1 className={s.h}>در حال انتقال به درگاه پرداخت…</h1>
            <Skeleton variant="detail" inset={false} />
          </>
        ) : (
          <>
            <h1 className={s.h}>
              {state.kind === 'refused' ? 'آدرس درگاه پرداخت معتبر نیست' : 'اتصال به درگاه انجام نشد'}
            </h1>
            <p className={s.sub}>
              {state.kind === 'refused'
                ? 'برای امنیت شما به این آدرس منتقل نشدید. سبد خرید حفظ شده است؛ دوباره تلاش کنید یا با پشتیبانی تماس بگیرید.'
                : 'اتصال برقرار نشد. سبد خرید حفظ شده است.'}
            </p>
            <div className={s.acts}>
              <Button
                size="lg"
                block
                onClick={() => {
                  setState({ kind: 'leaving' });
                  setRound((n) => n + 1);
                }}
              >
                تلاش دوباره
              </Button>
              <Button size="lg" block variant="secondary" onClick={() => go('cart')}>
                بازگشت به سبد خرید
              </Button>
            </div>
          </>
        )}
      </div>
    </PageContainer>
  );
}
