import { useState } from 'react';
import { Button } from '@/components/base/Button';
import { siteApi } from '../auth/session';
import { PageContainer } from '../components/PageContainer/PageContainer';
import { goUrl } from '../router/router';
import s from '../pages/payment/payment.module.css';

/**
 * Mock and dev builds only (KAN-154): stands in for the bank's page. It tells the mock server how the payment
 * ended, as the real gateway does with `/payments/callback/{provider}`, then sends the browser back to
 * `/pay/return` the way the bank would. The return page reads the result from the server.
 */
export default function MockGateway({ orderId }: { orderId: string }) {
  const [busy, setBusy] = useState(false);
  const finish = async (result: 'ok' | 'fail') => {
    setBusy(true);
    await siteApi()
      .GET('/payments/callback/{provider}', {
        params: { path: { provider: 'zibal' }, query: { orderId, result } as never },
      })
      .catch(() => undefined);
    goUrl(`/pay/return?order=${encodeURIComponent(orderId)}`);
  };
  return (
    <PageContainer>
      <div className={s.page}>
        <div className={s.card}>
          <p className={s.badge}>درگاه آزمایشی — هنوز درگاه بانکی واقعی وصل نشده است</p>
          <h1 className={s.h}>پرداخت آنلاین</h1>
        </div>
        <div className={s.acts}>
          <Button size="lg" block disabled={busy} onClick={() => void finish('ok')}>
            پرداخت موفق
          </Button>
          <Button size="lg" block variant="secondary" disabled={busy} onClick={() => void finish('fail')}>
            پرداخت ناموفق
          </Button>
        </div>
      </div>
    </PageContainer>
  );
}
