import {
  NewTicketPage,
  SupportHomePage,
  TicketPage,
  type SupportOrderRef,
} from '@/components/library/SupportPages';
import { WHILE_ACTIVE } from '@/lib/support';
import { usePanelNav } from '../../nav/nav';
import { useOrders } from '../../state/orders';
import { panelSupportApi } from '../../support/api';
import { panelSupportNav, useTicketAnswers } from '../../support/nav';
import { statusLabel } from '../../orders/present';
import type { PanelScreenProps } from '../StackScreens';

/**
 * Help & support (KAN-269, D-212, restaurant spec «پشتیبانی»): the current-order card («تماس فوری» with the
 * priority line, «مشکل این سفارش»), FAQ from `GET /r/faq`, «تیکت‌های من» + new ticket, phone and hours. The
 * shared pages know no phone or hour: all of it comes from `GET /r/support/settings`. Opened from the account
 * menu (no params: the newest active order is offered), from an order (`orderId`) or from an error page.
 */
export function HelpScreen({ route }: PanelScreenProps) {
  const orderId = route.params.orderId ?? '';
  const onTop = usePanelNav((n) => n.stack.at(-1)?.key === route.key);
  const order = useOrders((st) => {
    const list = Object.values(st.byId);
    return (
      (orderId ? (st.byId[orderId] ?? st.finished[orderId]) : undefined) ??
      list.sort((a, b) => Date.parse(b.placedAt ?? '') - Date.parse(a.placedAt ?? ''))[0]
    );
  });
  const ref: SupportOrderRef | null =
    order?.id && order.no
      ? {
          id: order.id,
          number: order.no,
          statusText: statusLabel(order),
          urgentCallUntil: order.status && order.status in ACTIVE ? WHILE_ACTIVE : null,
        }
      : null;
  return (
    <SupportHomePage
      api={panelSupportApi}
      nav={panelSupportNav}
      level={1}
      title="راهنما و پشتیبانی"
      order={ref}
      onTop={onTop}
    />
  );
}

/** The order is still open for the restaurant (the urgent call applies). */
const ACTIVE = { new: 1, prep: 1, ready: 1, way: 1 } as const;

/** New ticket: reasons from `GET /r/support/reasons`; from an order the order id goes with it. */
export function NewTicketScreen({ route }: PanelScreenProps) {
  return (
    <NewTicketPage
      api={panelSupportApi}
      nav={panelSupportNav}
      orderId={route.params.orderId}
      orderNumber={route.params.orderNumber}
    />
  );
}

/** One ticket; a live `ticket.answered` for it (or a tapped notification) shows the new answer. */
export function TicketScreen({ route }: PanelScreenProps) {
  const ticketId = route.params.ticketId ?? '';
  const onTop = usePanelNav((n) => n.stack.at(-1)?.key === route.key);
  const refreshKey = useTicketAnswers((a) => (a.id === ticketId ? a.n : 0));
  return (
    <TicketPage
      api={panelSupportApi}
      nav={panelSupportNav}
      ticketId={ticketId}
      onTop={onTop}
      refreshKey={refreshKey}
    />
  );
}
