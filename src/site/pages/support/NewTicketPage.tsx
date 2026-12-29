import { useMemo, useState } from 'react';
import { unwrap } from '@/api/useApi';
import { PhoneAction } from '@/components/library/SupportContactCard';
import { TicketComposer } from '@/components/library/TicketComposer';
import { TicketReasonPicker } from '@/components/library/TicketReasonPicker';
import { TopBar } from '@/components/library/TopBar';
import { toFaDigits } from '@/lib/format';
import { CANCEL_TICKET, cancelReason, phoneMode } from '@/lib/support';
import { toast } from '@/ui/toast';
import { siteApi } from '../../auth/session';
import { AsyncView } from '../../components/AsyncView/AsyncView';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { uploadTicketPhoto, useTicketSender } from '../../lib/supportApi';
import { useSiteQuery } from '../../lib/useSiteQuery';
import { back, replace, useRouter } from '../../router/router';
import s from '../static/static.module.css';

/**
 * `/support/new` (KAN-268, D-212): a ticket's reason (from `GET /support/reasons`; order-only reasons only
 * from an order), text and photos within `SupportInfo.attachments`. `?order=<id>` (from an order, or the old
 * report URL) sends the order id. On success the ticket replaces this page, so back returns where the user
 * came from. Guests are sent to login and return here by the route guard.
 */
export default function NewTicketPage() {
  const orderId = useRouter((st) => st.match?.query.order ?? '');
  const topic = useRouter((st) => st.match?.query.topic ?? '');
  const isCancel = !!orderId && topic === CANCEL_TICKET.topic;
  const mode = useMemo(() => phoneMode(), []);
  const [picked, setReason] = useState('');
  const send = useTicketSender();
  const data = useSiteQuery(async () => {
    const [reasons, info, order] = await Promise.all([
      unwrap(siteApi().GET('/support/reasons')),
      unwrap(siteApi().GET('/support/info')),
      orderId
        ? unwrap(siteApi().GET('/orders/{id}', { params: { path: { id: orderId } } }))
        : Promise.resolve(null),
    ]);
    return {
      reasons,
      rules: info.attachments,
      phone: info.phone,
      open: info.isOpenNow,
      number: order?.number ?? '',
    };
  }, [orderId]);

  return (
    <PageContainer>
      <div className={s.page}>
        <TopBar level={1} title={isCancel ? CANCEL_TICKET.title : 'ثبت تیکت جدید'} onBack={back} />
        <AsyncView
          state={data}
          empty={{ art: 'dk-cafe', title: 'موضوعی ثبت نشده', text: 'فعلاً امکان ثبت تیکت نیست.' }}
        >
          {(d) => {
            const reasons = d.reasons.filter((r) => orderId || !r.orderRequired);
            const preset = isCancel ? cancelReason(reasons) : '';
            const reason = picked || preset;
            return (
              <>
                {d.number ? (
                  <p className={s.intro}>{`این تیکت برای سفارش ${toFaDigits(d.number)} ثبت می‌شود.`}</p>
                ) : null}
                {isCancel ? <p className={s.intro}>{CANCEL_TICKET.hint}</p> : null}
                {preset ? null : <TicketReasonPicker reasons={reasons} value={reason} onChange={setReason} />}
                <TicketComposer
                  rules={d.rules}
                  blocked={!reason}
                  initialText={isCancel ? CANCEL_TICKET.text : ''}
                  submitLabel={isCancel ? 'ثبت درخواست لغو' : 'ثبت تیکت'}
                  onUpload={uploadTicketPhoto}
                  onSend={({ text, attachmentIds }) =>
                    send(
                      (key) =>
                        siteApi().POST('/support/tickets', {
                          params: { header: { 'Idempotency-Key': key } },
                          body: { reasonCode: reason, text, attachmentIds, orderId: orderId || null },
                        }),
                      (t) => {
                        toast('تیکت شما ثبت شد', 'success');
                        replace('ticket', { id: t.id });
                      },
                    )
                  }
                />
                {isCancel && d.phone && d.open !== false ? (
                  <PhoneAction
                    phone={d.phone}
                    label="تماس با پشتیبانی"
                    copyLabel="کپی شماره‌ی پشتیبانی"
                    mode={mode}
                  />
                ) : null}
              </>
            );
          }}
        </AsyncView>
      </div>
    </PageContainer>
  );
}
