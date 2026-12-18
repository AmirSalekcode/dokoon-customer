import { useEffect, useMemo, useState } from 'react';
import { ApiError, type ErrorKind } from '@/api/errors';
import { formatMoney, toFaDigits } from '@/lib/format';
import { phoneMode, type TicketStatus } from '@/lib/support';
import {
  useLoad,
  type Loaded,
  useTicketSender,
  type SupportApi,
  type SupportSettingsView,
  type TicketDetailItem,
} from '@/lib/supportApi';
import { Button } from '../base/Button';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { FaqItem } from './FaqItem';
import { InfoList } from './InfoList';
import { LoadingState } from './LoadingState';
import { SupportContactCard } from './SupportContactCard';
import { SupportOrderCard } from './SupportOrderCard';
import { TicketComposer } from './TicketComposer';
import { TicketReasonPicker } from './TicketReasonPicker';
import { TicketRow, TicketStatusBadge } from './TicketRow';
import { TicketThread } from './TicketThread';
import { TopBar } from './TopBar';
import s from './SupportPages.module.css';

/**
 * Support pages shared by the restaurant panel and the courier app (KAN-269, D-212): support home (order card →
 * FAQ → my tickets → phone + hours), new ticket, one ticket, and the order card used inside an order.
 * They know no endpoint: each app passes a `SupportApi` over its own contract and its own navigation.
 * Phone, hours, reasons, FAQ and photo limits come from the server only (D-221). No live chat.
 */
export interface SupportNav {
  back: () => void;
  openTicket: (id: string) => void;
  newTicket: (order?: { id: string; number: string }) => void;
  /** After a ticket was created: replace the form with the ticket, so back returns where the user came from. */
  replaceWithTicket: (id: string) => void;
  showError: (kind: ErrorKind) => void;
}

/** An order the support page or card is about. `urgentCallUntil` null → no urgent call, the ticket stays. */
export interface SupportOrderRef {
  id: string;
  number: string;
  statusText?: string;
  urgentCallUntil: string | null;
}

/** The line used inside an order: the restaurants' priority line, else the common phone (D-220). */
export const orderCallPhone = (st: SupportSettingsView) => st.restaurantPriorityPhone || st.phone || null;

/** 401 / 403 / 404 on a page's main read leave for the full-page error; anything else keeps the retry state. */
function useFullPage(load: Loaded<unknown>, nav: SupportNav) {
  useEffect(() => {
    if (load.status !== 'error') return;
    const e = load.error;
    if (e instanceof ApiError && (e.kind === 'e401' || e.kind === 'e403' || e.kind === 'e404'))
      nav.showError(e.kind);
  }, [load, nav]);
}

interface PageProps {
  api: SupportApi;
  nav: SupportNav;
  /** Heading level of the top bar (1 when it is the screen's main heading). */
  level?: 1 | 2;
}

/** Order card inside an order's detail (§3.3): «تماس فوری» (priority line) + «مشکل این سفارش». */
export function OrderSupportCard({
  api,
  order,
  onProblem,
}: {
  api: SupportApi;
  order: SupportOrderRef;
  onProblem: () => void;
}) {
  const mode = useMemo(() => phoneMode(), []);
  const st = useLoad(() => api.settings(), [api]);
  // Settings that cannot load must never block the order: the ticket button still works.
  const settings = st.status === 'success' ? st.data : null;
  return (
    <SupportOrderCard
      orderNumber={order.number}
      statusText={order.statusText}
      phone={settings ? orderCallPhone(settings) : null}
      urgentCallUntil={order.urgentCallUntil}
      isOpenNow={settings?.isOpenNow ?? null}
      mode={mode}
      onProblem={onProblem}
    />
  );
}

/** Support home: order card, FAQ, «تیکت‌های من» + «ثبت تیکت جدید», phone and hours. */
export function SupportHomePage({
  api,
  nav,
  level,
  order,
  onTop = true,
  title = 'پشتیبانی',
}: PageProps & { order?: SupportOrderRef | null; onTop?: boolean; title?: string }) {
  const mode = useMemo(() => phoneMode(), []);
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const st = useLoad(() => api.settings(), [api]);
  const faq = useLoad(async () => (api.faq ? api.faq() : []), [api]);
  const tickets = useLoad(() => api.tickets(), [api, onTop]);
  useFullPage(st, nav);

  const body = () => {
    if (st.status === 'loading') return <LoadingState variant="list" />;
    if (st.status === 'error') return <ErrorState onRetry={st.reload} />;
    const d = st.data;
    const faqs = faq.status === 'success' ? faq.data.filter((f) => f.q && f.a) : [];
    return (
      <>
        {order ? (
          <SupportOrderCard
            orderNumber={order.number}
            statusText={order.statusText}
            phone={orderCallPhone(d)}
            urgentCallUntil={order.urgentCallUntil}
            isOpenNow={d.isOpenNow}
            mode={mode}
            onProblem={() => nav.newTicket({ id: order.id, number: order.number })}
          />
        ) : null}

        {api.faq ? (
          <>
            <h2 className={s.h}>پرسش‌های پرتکرار</h2>
            {faq.status === 'loading' ? <LoadingState variant="list" /> : null}
            {faq.status === 'error' ? <ErrorState onRetry={faq.reload} /> : null}
            {faq.status === 'success' && faqs.length === 0 ? (
              <EmptyState art="dk-cafe" title="پرسشی ثبت نشده" text="سؤالتان را با ثبت تیکت بپرسید." />
            ) : null}
            {faqs.map((f, i) => (
              <FaqItem
                key={f.q}
                q={f.q}
                a={f.a}
                open={openIdx === i}
                onToggle={() => setOpenIdx(openIdx === i ? null : i)}
              />
            ))}
          </>
        ) : null}

        <h2 className={s.h}>تیکت‌های من</h2>
        {tickets.status === 'loading' ? <LoadingState variant="list" /> : null}
        {tickets.status === 'error' ? <ErrorState onRetry={tickets.reload} /> : null}
        {tickets.status === 'success' && tickets.data.length === 0 ? (
          <p className={s.desc}>هنوز تیکتی ثبت نکرده‌اید.</p>
        ) : null}
        {tickets.status === 'success' && tickets.data.length > 0 ? (
          <ul className={s.list} aria-label="تیکت‌های من">
            {tickets.data.map((t) => (
              <li key={t.id}>
                <TicketRow ticket={t} onOpen={() => nav.openTicket(t.id)} />
              </li>
            ))}
          </ul>
        ) : null}
        <Button size="lg" block variant="secondary" icon="plus" onClick={() => nav.newTicket()}>
          ثبت تیکت جدید
        </Button>

        <SupportContactCard
          phone={d.phone}
          hours={d.workingHours}
          isOpenNow={d.isOpenNow}
          nextOpenAt={d.nextOpenAt}
          mode={mode}
          onTicket={() => nav.newTicket()}
        />
      </>
    );
  };

  return (
    <div className={s.page}>
      <TopBar title={title} level={level} onBack={nav.back} />
      <div className={s.body}>{body()}</div>
    </div>
  );
}

/** New ticket: reasons from data (order-only reasons only from an order); an order id travels with it. */
export function NewTicketPage({
  api,
  nav,
  level,
  orderId = '',
  orderNumber = '',
}: PageProps & { orderId?: string; orderNumber?: string }) {
  const [reason, setReason] = useState('');
  const send = useTicketSender(nav.showError);
  const data = useLoad(async () => {
    const [reasons, settings] = await Promise.all([api.reasons(), api.settings()]);
    return { reasons, rules: settings.attachments };
  }, [api]);
  useFullPage(data, nav);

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
          onUpload={(f) => api.upload(f)}
          onSend={({ text, attachmentIds }) =>
            send(
              (key) => api.create(key, { reasonCode: reason, text, attachmentIds, orderId: orderId || null }),
              (t) => nav.replaceWithTicket(t.id),
            )
          }
        />
      </>
    );
  };

  return (
    <div className={s.page}>
      <TopBar title="ثبت تیکت جدید" level={level} onBack={nav.back} />
      <div className={s.body}>{body()}</div>
    </div>
  );
}

/**
 * One ticket: status, reason, order, the conversation with photos and a reply box. Opened from the list or
 * from a notification / the live `ticket.answered` event (`refreshKey` changes → the thread is read again).
 */
export function TicketPage({
  api,
  nav,
  level,
  ticketId,
  onTop = true,
  refreshKey = 0,
}: PageProps & { ticketId: string; onTop?: boolean; refreshKey?: number }) {
  const send = useTicketSender(nav.showError);
  const [fresh, setFresh] = useState<TicketDetailItem | null>(null);
  const data = useLoad(async () => {
    const [ticket, settings] = await Promise.all([api.ticket(ticketId), api.settings()]);
    setFresh(null);
    return { ticket, rules: settings.attachments };
  }, [api, ticketId, onTop, refreshKey]);
  useFullPage(data, nav);

  const t = fresh ?? (data.status === 'success' ? data.data.ticket : null);

  const body = () => {
    if (data.status === 'error' && !t) {
      // A 404 (someone else's ticket or a stale notification) is a full page; show the retry for the rest.
      return <ErrorState onRetry={data.reload} />;
    }
    if (!t || data.status !== 'success') return <LoadingState variant="list" />;
    const refund = (t as { refundCode?: { code?: string; amount?: number } | null }).refundCode;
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
                    label: 'کد بازگشت وجه',
                    value: refund.amount ? `${refund.code} (${formatMoney(refund.amount)})` : refund.code,
                  },
                ]
              : []),
          ]}
        />
        <TicketThread messages={t.messages} />
        <TicketComposer
          rules={data.data.rules}
          label="پاسخ شما"
          placeholder="پیام خود را بنویسید"
          submitLabel="ارسال پیام"
          onUpload={(f) => api.upload(f)}
          onSend={({ text, attachmentIds }) =>
            send((key) => api.reply(ticketId, key, { text, attachmentIds }), setFresh)
          }
        />
      </>
    );
  };

  return (
    <div className={s.page}>
      <TopBar title={t ? `تیکت ${toFaDigits(t.number)}` : 'تیکت'} level={level} onBack={nav.back} />
      <div className={s.body}>{body()}</div>
    </div>
  );
}
