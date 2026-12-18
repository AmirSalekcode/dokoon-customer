import { useState } from 'react';
import type { components } from '@/api/schema';
import { unwrap } from '@/api/useApi';
import { InfoList } from '@/components/library/InfoList';
import { TicketComposer } from '@/components/library/TicketComposer';
import { TicketStatusBadge } from '@/components/library/TicketRow';
import { TicketThread, type TicketMessageView } from '@/components/library/TicketThread';
import { TopBar } from '@/components/library/TopBar';
import { formatMoney, toFaDigits } from '@/lib/format';
import type { TicketStatus } from '@/lib/support';
import { siteApi } from '../../auth/session';
import { AsyncView } from '../../components/AsyncView/AsyncView';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { uploadTicketPhoto, useTicketSender } from '../../lib/supportApi';
import { useSiteQuery } from '../../lib/useSiteQuery';
import { back, useRouter } from '../../router/router';
import s from '../static/static.module.css';

type Detail = components['schemas']['SupportTicketDetail'];

/**
 * `/support/tickets/:id` (KAN-268, D-212): status, reason, order, the conversation with photos and a reply
 * box. Someone else's ticket is a 404 from the server (the site's 404 page). A cash-order refund code (D-218)
 * shows here too.
 */
export default function TicketPage() {
  const id = useRouter((st) => st.match?.params.id ?? '');
  const send = useTicketSender();
  const [fresh, setFresh] = useState<Detail | null>(null);
  const data = useSiteQuery(async () => {
    const [ticket, info] = await Promise.all([
      unwrap(siteApi().GET('/support/tickets/{id}', { params: { path: { id } } })),
      unwrap(siteApi().GET('/support/info')),
    ]);
    setFresh(null);
    return { ticket, rules: info.attachments };
  }, [id]);

  return (
    <PageContainer>
      <div className={s.page}>
        <TopBar
          level={1}
          title={data.status === 'success' ? `تیکت ${toFaDigits(data.data.ticket.number ?? '')}` : 'تیکت'}
          onBack={back}
        />
        <AsyncView state={data} empty={{ art: 'dk-cafe', title: 'تیکت پیدا نشد', text: '' }}>
          {(d) => {
            const t = fresh ?? d.ticket;
            const refund = t.refundCode as { code?: string; amount?: number } | null | undefined;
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
                            value: refund.amount
                              ? `${refund.code} (${formatMoney(refund.amount)})`
                              : refund.code,
                          },
                        ]
                      : []),
                  ]}
                />
                <TicketThread messages={(t.messages ?? []) as TicketMessageView[]} />
                <TicketComposer
                  rules={d.rules}
                  label="پاسخ شما"
                  placeholder="پیام خود را بنویسید"
                  submitLabel="ارسال پیام"
                  onUpload={uploadTicketPhoto}
                  onSend={({ text, attachmentIds }) =>
                    send(
                      (key) =>
                        siteApi().POST('/support/tickets/{id}/messages', {
                          params: { path: { id }, header: { 'Idempotency-Key': key } },
                          body: { text, attachmentIds },
                        }),
                      setFresh,
                    )
                  }
                />
              </>
            );
          }}
        </AsyncView>
      </div>
    </PageContainer>
  );
}
