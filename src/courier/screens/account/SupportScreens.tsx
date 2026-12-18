import { NewTicketPage, SupportHomePage, TicketPage } from '@/components/library/SupportPages';
import { courierSupportApi } from '../../support/api';
import { courierSupportNav } from '../../support/nav';
import { useCourierNav } from '../../nav/nav';
import { useActiveOrder } from '../../state/active';
import { WHILE_ACTIVE } from '@/lib/support';
import type { CourierScreenProps as ScreenProps } from '../types';

/**
 * «پشتیبانی» (KAN-269, D-212): the active-order card (direct call + «مشکل این سفارش»), the FAQ, «تیکت‌های من»
 * with a new ticket, phone and hours. Phone, hours and reasons come from the server (D-220, D-221).
 */
export function SupportScreen({ route }: ScreenProps) {
  const order = useActiveOrder((st) => st.order);
  const onTop = useCourierNav((n) => n.stack.at(-1)?.key === route.key);
  const ref = order?.id
    ? { id: order.id, number: String(order.no ?? ''), urgentCallUntil: WHILE_ACTIVE }
    : null;
  return (
    <SupportHomePage api={courierSupportApi} nav={courierSupportNav} level={1} order={ref} onTop={onTop} />
  );
}

export function NewTicketScreen({ route }: ScreenProps) {
  return (
    <NewTicketPage
      api={courierSupportApi}
      nav={courierSupportNav}
      orderId={route.params.orderId}
      orderNumber={route.params.orderNumber}
    />
  );
}

export function TicketScreen({ route }: ScreenProps) {
  const onTop = useCourierNav((n) => n.stack.at(-1)?.key === route.key);
  return (
    <TicketPage
      api={courierSupportApi}
      nav={courierSupportNav}
      ticketId={route.params.ticketId ?? ''}
      onTop={onTop}
    />
  );
}
