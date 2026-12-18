import { useState } from 'react';
import { api } from '@/api/client';
import { unwrap, useApi } from '@/api/useApi';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { TicketComposer } from '@/components/library/TicketComposer';
import { TicketReasonPicker } from '@/components/library/TicketReasonPicker';
import { TopBar } from '@/components/library/TopBar';
import { uploadTicketPhoto, useTicketSender } from '@/features/supportApi';
import { toFaDigits } from '@/lib/format';
import { useNav } from '@/nav/nav';
import { toast } from '@/ui/toast';
import type { ScreenProps } from '../registry';
import s from './more.module.css';

/**
 * New ticket (KAN-267, D-212): reason from `GET /support/reasons` (order-only reasons only from an order),
 * text and photos within `SupportInfo.attachments`. From an order the order id goes with it. On success the
 * ticket replaces this screen, so back returns where the user came from.
 */
export function NewTicketScreen({ route }: ScreenProps) {
  const orderId = route.params.orderId ?? '';
  const orderNumber = route.params.orderNumber ?? '';
  const { back, setTop } = useNav.getState();
  const [reason, setReason] = useState('');
  const send = useTicketSender();
  const data = useApi(async () => {
    const [reasons, info] = await Promise.all([
      unwrap(api.GET('/support/reasons')),
      unwrap(api.GET('/support/info')),
    ]);
    return { reasons, rules: info.attachments };
  }, []);

  const body = () => {
    if (data.status === 'loading') return <LoadingState variant="list" />;
    if (data.status === 'error') return <ErrorState onRetry={data.reload} />;
    const reasons = data.data.reasons.filter((r) => orderId || !r.orderRequired);
    return (
      <>
        {orderNumber ? (
          <p className={s.note}>{`این تیکت برای سفارش ${toFaDigits(orderNumber)} ثبت می‌شود.`}</p>
        ) : null}
        <TicketReasonPicker reasons={reasons} value={reason} onChange={setReason} />
        <TicketComposer
          rules={data.data.rules}
          blocked={!reason}
          submitLabel="ثبت تیکت"
          onUpload={uploadTicketPhoto}
          onSend={({ text, attachmentIds }) =>
            send(
              (key) =>
                api.POST('/support/tickets', {
                  params: { header: { 'Idempotency-Key': key } },
                  body: { reasonCode: reason, text, attachmentIds, orderId: orderId || null },
                }),
              (t) => {
                toast('تیکت شما ثبت شد', 'success');
                setTop('ticket', { ticketId: t.id });
              },
            )
          }
        />
      </>
    );
  };

  return (
    <div className={s.page}>
      <TopBar title="ثبت تیکت جدید" onBack={() => back()} />
      <div className={s.body}>{body()}</div>
    </div>
  );
}
