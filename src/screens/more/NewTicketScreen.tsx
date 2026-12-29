import { useMemo, useState } from 'react';
import { api } from '@/api/client';
import { unwrap, useApi } from '@/api/useApi';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { PhoneAction } from '@/components/library/SupportContactCard';
import { TicketComposer } from '@/components/library/TicketComposer';
import { TicketReasonPicker } from '@/components/library/TicketReasonPicker';
import { TopBar } from '@/components/library/TopBar';
import { uploadTicketPhoto, useTicketSender } from '@/features/supportApi';
import { toFaDigits } from '@/lib/format';
import { CANCEL_TICKET, cancelReason, phoneMode } from '@/lib/support';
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
  const isCancel = !!orderId && route.params.topic === CANCEL_TICKET.topic;
  const mode = useMemo(() => phoneMode(), []);
  const [picked, setReason] = useState('');
  const send = useTicketSender();
  const data = useApi(async () => {
    const [reasons, info] = await Promise.all([
      unwrap(api.GET('/support/reasons')),
      unwrap(api.GET('/support/info')),
    ]);
    return { reasons, rules: info.attachments, phone: info.phone, open: info.isOpenNow };
  }, []);

  const body = () => {
    if (data.status === 'loading') return <LoadingState variant="list" />;
    if (data.status === 'error') return <ErrorState onRetry={data.reload} />;
    const reasons = data.data.reasons.filter((r) => orderId || !r.orderRequired);
    const preset = isCancel ? cancelReason(reasons) : '';
    const reason = picked || preset;
    return (
      <>
        {orderNumber ? (
          <p className={s.note}>{`این تیکت برای سفارش ${toFaDigits(orderNumber)} ثبت می‌شود.`}</p>
        ) : null}
        {isCancel ? <p className={s.note}>{CANCEL_TICKET.hint}</p> : null}
        {preset ? null : <TicketReasonPicker reasons={reasons} value={reason} onChange={setReason} />}
        <TicketComposer
          rules={data.data.rules}
          blocked={!reason}
          initialText={isCancel ? CANCEL_TICKET.text : ''}
          submitLabel={isCancel ? 'ثبت درخواست لغو' : 'ثبت تیکت'}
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
        {isCancel && data.data.phone && data.data.open !== false ? (
          <PhoneAction
            phone={data.data.phone}
            label="تماس با پشتیبانی"
            copyLabel="کپی شماره‌ی پشتیبانی"
            mode={mode}
          />
        ) : null}
      </>
    );
  };

  return (
    <div className={s.page}>
      <TopBar title={isCancel ? CANCEL_TICKET.title : 'ثبت تیکت جدید'} onBack={() => back()} />
      <div className={s.body}>{body()}</div>
    </div>
  );
}
