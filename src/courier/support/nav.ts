import type { SupportNav } from '@/components/library/SupportPages';
import { useCourierNav } from '../nav/nav';

/** The shared support pages on the courier's stack (KAN-269). */
export const courierSupportNav: SupportNav = {
  back: () => useCourierNav.getState().back(),
  openTicket: (id) => useCourierNav.getState().push('ticket', { ticketId: id }),
  newTicket: (order) =>
    useCourierNav.getState().push('newticket', order ? { orderId: order.id, orderNumber: order.number } : {}),
  replaceWithTicket: (id) => useCourierNav.getState().setTop('ticket', { ticketId: id }),
  showError: (kind) => useCourierNav.getState().showError(kind),
};
