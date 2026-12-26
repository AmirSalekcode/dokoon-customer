import { useEffect } from 'react';
import { toast } from '@/ui/toast';
import { startNativeOrderNotifications } from '../native/orderNotify';
import { startAlerts } from '../orders/alerts';
import { onLiveEvent, reconnectLive, startLive, stopLive } from '../realtime/live';
import { useNotifs } from '../state/notifs';
import { useShift } from '../state/shift';
import { useTicketAnswers } from '../support/nav';
import { BRAND } from '@/brand';

/**
 * Live orders while the shift is on (KAN-62): the WebSocket, the new-order alert, Dokoon's messages as toasts,
 * and a reconnect when the browser is back online. Shared by the app shell and the site's panel (KAN-160).
 * `native`: Android app only — a local notification while the app is in the background (KAN-72).
 */
export function useShiftLive({ native = true }: { native?: boolean } = {}) {
  const shiftOn = useShift((st) => st.started);
  useEffect(() => {
    if (!shiftOn) return;
    startLive();
    const stopAlerts = startAlerts();
    // Android app: a local notification for new orders while the app is in the background (KAN-72).
    const stopNotify = native ? startNativeOrderNotifications() : () => {};
    // Dokoon's messages and newly required documents (KAN-70): a toast; the lists pick them up.
    const stopNotes = onLiveEvent((m) => {
      if (m.event === 'notification.created') {
        useNotifs.getState().add(m.data);
        toast(`پیام تازه از ${BRAND.name}: ${m.data.title ?? ''}`, 'info', 2600);
      } else if (m.event === 'ticket.answered') {
        // The open ticket re-reads; the list shows the unread answer; the notification opens the ticket.
        useTicketAnswers.setState((a) => ({ id: m.data.ticketId, n: a.n + 1 }));
        toast('پشتیبانی به تیکت شما پاسخ داد (حساب ← راهنما و پشتیبانی)', 'info', 3000);
      } else if (m.event === 'doc.required') {
        toast(
          `${BRAND.name} مدرک تازه‌ای لازم دارد: ${m.data.label ?? ''} (حساب ← اطلاعات رستوران)`,
          'warn',
          4000,
        );
      }
    });
    window.addEventListener('online', reconnectLive);
    return () => {
      window.removeEventListener('online', reconnectLive);
      stopAlerts();
      stopNotify();
      stopNotes();
      stopLive();
    };
  }, [shiftOn, native]);
}
