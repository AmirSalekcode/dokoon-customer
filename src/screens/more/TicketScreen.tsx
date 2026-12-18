import { useState } from 'react';
import { api } from '@/api/client';
import type { components } from '@/api/schema';
import { unwrap, useApi } from '@/api/useApi';
import { ErrorState } from '@/components/library/ErrorState';
import { InfoList } from '@/components/library/InfoList';
import { LoadingState } from '@/components/library/LoadingState';
import { TicketComposer } from '@/components/library/TicketComposer';
import { TicketStatusBadge } from '@/components/library/TicketRow';
import { TicketThread, type TicketMessageView } from '@/components/library/TicketThread';
import { TopBar } from '@/components/library/TopBar';
import type { TicketStatus } from '@/lib/support';
import { uploadTicketPhoto, useTicketSender } from '@/features/supportApi';
import { formatMoney, toFaDigits } from '@/lib/format';
import { useNav } from '@/nav/nav';
import type { ScreenProps } from '../registry';
import s from './more.module.css';

type Detail = components['schemas']['SupportTicketDetail'];

/**
 * One ticket (KAN-267, D-212): status, reason, order, the conversation with photos and a reply box. Opened
 * from «تیکت‌های من» or a notification (`target.screen = ticket`). A cash-order refund code (D-218) shows
 * here too. Someone else's ticket is a 404 from the server (full-page e404).
 */
export function TicketScreen({ route }: ScreenProps) {
  const ticketId = route.params.ticketId ?? '';
  const back = useNav((n) => n.back);
  const onTop = useNav((n) => n.stack.at(-1)?.key === route.key);
  const send = useTicketSender();
  const [fresh, setFresh] = useState<Detail | null>(null);
  const data = useApi(async () => {
    const [ticket, info] = await Promise.all([
      unwrap(api.GET('/support/tickets/{id}', { params: { path: { id: ticketId } } })),
      unwrap(api.GET('/support/info')),
    ]);
    setFresh(null);
    return { ticket, rules: info.attachments };
  }, [ticketId, onTop]);

  const t = fresh ?? (data.status === 'success' ? data.data.ticket : null);

  const body = () => {
    if (data.status === 'loading' && !t) return <LoadingState variant="list" />;
    if (data.status === 'error') return <ErrorState onRetry={data.reload} />;
    if (!t || data.status !== 'success') return <LoadingState variant="list" />;
    const refund = t.refundCode as { code?: string; amount?: number; value?: number } | null | undefined;
    return (
      <>
        <div>
          <TicketStatusBadge status={t.status as TicketStatus} />
        </div>
        <InfoList
          rows={[
            { label: 'موضوع', value: t.reasonLabel ?? '—' },
            ...(t.orderNumber ? [{ label: 'سفارش', value: toFaDigits(t.orderNumber) }] : []),
            ...(refund?.code
              ? [
                  {
                    label: 'کد تخفیف بازگشت وجه',
                    value: refund.amount ? `${refund.code} (${formatMoney(refund.amount)})` : refund.code,
                  },
                ]
              : []),
          ]}
        />
        <TicketThread messages={(t.messages ?? []) as TicketMessageView[]} />
        <TicketComposer
          rules={data.data.rules}
          label="پاسخ شما"
          placeholder="پیام خود را بنویسید"
          submitLabel="ارسال پیام"
          onUpload={uploadTicketPhoto}
          onSend={({ text, attachmentIds }) =>
            send(
              (key) =>
                api.POST('/support/tickets/{id}/messages', {
                  params: { path: { id: ticketId }, header: { 'Idempotency-Key': key } },
                  body: { text, attachmentIds },
                }),
              setFresh,
            )
          }
        />
      </>
    );
  };

  return (
    <div className={s.page}>
      <TopBar title={t ? `تیکت ${toFaDigits(t.number)}` : 'تیکت'} onBack={() => back()} />
      <div className={s.body}>{body()}</div>
    </div>
  );
}
