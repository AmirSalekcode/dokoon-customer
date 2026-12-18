import { useMemo, useState } from 'react';
import { api } from '@/api/client';
import { unwrap, useApi } from '@/api/useApi';
import { openGuarded } from '@/auth/flow';
import { useSession } from '@/auth/session';
import { Button } from '@/components/base/Button';
import { EmptyState } from '@/components/library/EmptyState';
import { ErrorState } from '@/components/library/ErrorState';
import { FaqItem } from '@/components/library/FaqItem';
import { LoadingState } from '@/components/library/LoadingState';
import { SupportContactCard } from '@/components/library/SupportContactCard';
import { SupportOrderCard } from '@/components/library/SupportOrderCard';
import { TicketRow } from '@/components/library/TicketRow';
import { TopBar } from '@/components/library/TopBar';
import { statusText } from '@/features/orderStatus';
import { phoneMode, type SupportHoursLike, type TicketStatus } from '@/lib/support';
import { useNav } from '@/nav/nav';
import type { ScreenProps } from '../registry';
import s from './more.module.css';

/**
 * Support (KAN-267, D-212, work order §3.2): order card («تماس فوری», «مشکل این سفارش») → FAQ →
 * «تیکت‌های من» + «ثبت تیکت جدید» → phone + hours. Guests see FAQ + phone; tickets need login and come back
 * here. Phone, hours and limits come only from the server (D-220, D-221). Opened from the menu (no params)
 * or from an order (`orderId`: the card is for that order). No live chat.
 */
export function SupportScreen({ route }: ScreenProps) {
  const orderId = route.params.orderId ?? '';
  const { back, push } = useNav.getState();
  const loggedIn = useSession((st) => !!st.accessToken);
  const onTop = useNav((n) => n.stack.at(-1)?.key === route.key);
  const mode = useMemo(() => phoneMode(), []);
  const [openIdx, setOpenIdx] = useState<number | null>(null);

  const info = useApi(() => unwrap(api.GET('/support/info')), [loggedIn]);
  const tickets = useApi(
    async () => (loggedIn ? unwrap(api.GET('/support/tickets')) : null),
    [loggedIn, onTop],
    { fullPageErrors: false },
  );
  const order = useApi(
    async () =>
      orderId && loggedIn ? unwrap(api.GET('/orders/{id}', { params: { path: { id: orderId } } })) : null,
    [orderId, loggedIn],
    { fullPageErrors: false },
  );

  const newTicket = (params?: Record<string, string>) => openGuarded('newticket', params);

  const body = () => {
    if (info.status === 'loading') return <LoadingState variant="list" />;
    if (info.status === 'error') return <ErrorState onRetry={info.reload} />;
    const d = info.data;
    const faqs = (d.faqs ?? []).filter((f) => f.q && f.a);

    // The order card: the order this page was opened from, else the server's active order (signed in only).
    let card: { id: string; number: string; status?: string; until: string | null } | null = null;
    if (orderId) {
      const o = order.status === 'success' ? order.data : null;
      if (o)
        card = {
          id: orderId,
          number: o.number ?? '',
          status: statusText(o),
          until: o.urgentCallUntil ?? null,
        };
    } else if (loggedIn && d.activeOrder?.id) {
      const a = d.activeOrder;
      card = { id: a.id!, number: a.number ?? '', until: a.urgentCallUntil ?? null };
    }

    return (
      <>
        {card ? (
          <SupportOrderCard
            orderNumber={card.number}
            statusText={card.status}
            phone={d.phone}
            urgentCallUntil={card.until}
            isOpenNow={d.isOpenNow ?? null}
            mode={mode}
            onProblem={() => newTicket({ orderId: card.id, orderNumber: card.number })}
          />
        ) : null}

        <h2 className={s.h}>پرسش‌های پرتکرار</h2>
        {faqs.length === 0 ? (
          <EmptyState art="dk-cafe" title="پرسشی ثبت نشده" text="سؤالتان را با ثبت تیکت بپرسید." />
        ) : (
          faqs.map((f, i) => (
            <FaqItem
              key={f.q}
              q={f.q!}
              a={f.a!}
              open={openIdx === i}
              onToggle={() => setOpenIdx(openIdx === i ? null : i)}
            />
          ))
        )}

        <h2 className={s.h}>تیکت‌های من</h2>
        {tickets.status === 'loading' ? <LoadingState variant="list" /> : null}
        {tickets.status === 'error' ? <ErrorState onRetry={tickets.reload} /> : null}
        {tickets.status === 'success' && !tickets.data ? (
          <p className={s.desc}>برای ثبت و پیگیری تیکت وارد حساب خود شوید.</p>
        ) : null}
        {tickets.status === 'success' && tickets.data ? (
          (tickets.data.items ?? []).length === 0 ? (
            <p className={s.desc}>هنوز تیکتی ثبت نکرده‌اید.</p>
          ) : (
            <ul className={s.steps} aria-label="تیکت‌های من">
              {(tickets.data.items ?? []).map((t) => (
                <li key={t.id}>
                  <TicketRow
                    ticket={{ ...t, status: t.status as TicketStatus }}
                    onOpen={() => push('ticket', { ticketId: t.id })}
                  />
                </li>
              ))}
            </ul>
          )
        ) : null}
        <Button size="lg" block variant="secondary" icon="plus" onClick={() => newTicket()}>
          ثبت تیکت جدید
        </Button>

        <SupportContactCard
          phone={d.phone}
          hours={(d.workingHours ?? null) as SupportHoursLike | null}
          isOpenNow={d.isOpenNow ?? null}
          nextOpenAt={d.nextOpenAt ?? null}
          mode={mode}
          onTicket={() => newTicket()}
        />
      </>
    );
  };

  return (
    <div className={s.page}>
      <TopBar title="پشتیبانی" onBack={() => back()} />
      <div className={s.body}>{body()}</div>
    </div>
  );
}
