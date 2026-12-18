import { create } from 'zustand';
import type { SupportNav } from '@/components/library/SupportPages';
import { usePanelNav } from '../nav/nav';

/** The shared support pages on the panel's stack (KAN-269). */
export const panelSupportNav: SupportNav = {
  back: () => usePanelNav.getState().back(),
  openTicket: (id) => usePanelNav.getState().push('ticket', { ticketId: id }),
  newTicket: (order) =>
    usePanelNav.getState().push('newticket', order ? { orderId: order.id, orderNumber: order.number } : {}),
  replaceWithTicket: (id) => usePanelNav.getState().setTop('ticket', { ticketId: id }),
  showError: (kind) => usePanelNav.getState().showError(kind),
};

/** Live `ticket.answered`: the open ticket page re-reads when its own id changes here. */
export const useTicketAnswers = create<{ id: string; n: number }>(() => ({ id: '', n: 0 }));
