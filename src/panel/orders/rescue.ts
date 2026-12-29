import { formatMoney } from '@/lib/format';
import { toast } from '@/ui/toast';
import { panelApi, type PanelApi } from '../api/client';
import { businessError } from '../api/errors';
import type { LoghmechiCourierQuote, Order } from '../api/types';
import { showFullPageError } from '../errors/fullPage';
import { askConfirm } from '../shell/confirm';
import { useHistory } from '../state/history';
import { isActive, useOrders } from '../state/orders';
import { TOAST_MS } from './actions';
import { BRAND } from '@/brand';

/** D-249: the order's own courier is not available any more; a Dokoon courier takes it over. */
export const RESCUE_LABEL = `درخواست پیک ${BRAND.name}`;
export const RESCUE_DONE = `پیک ${BRAND.name} برای این سفارش درخواست شد`;
export const RESCUE_NOTICE = `پیک شما در دسترس نبود؛ این سفارش با پیک ${BRAND.name} ارسال می‌شود.`;
const RESCUE_FAILED = `درخواست پیک ${BRAND.name} ثبت نشد؛ دوباره تلاش کنید`;

/**
 * The warning (D-249) with the server's number. When the customer's delivery fee already covers the Dokoon
 * courier (`difference` = 0) nothing is charged, and the text says so instead of showing «۰ تومان».
 */
export function rescueWarning(q: Pick<LoghmechiCourierQuote, 'difference'>): string {
  return q.difference > 0
    ? `چون روش ارسال را به‌موقع تغییر نداده‌اید، مابه‌التفاوت هزینه‌ی پیک ${BRAND.name} (${formatMoney(q.difference)}) از تسویه‌ی بعدی شما کم می‌شود. مبلغ مشتری تغییری نمی‌کند و بعد از درخواست نمی‌توانید به پیک خودتان برگردید.`
    : `هزینه‌ی ارسالی که مشتری پرداخته برای پیک ${BRAND.name} کافی است و چیزی از شما کم نمی‌شود. مبلغ مشتری تغییری نمی‌کند و بعد از درخواست نمی‌توانید به پیک خودتان برگردید.`;
}

function settle(o: Order) {
  useOrders.getState().upsert(o);
  if (!isActive(o)) useHistory.getState().invalidate();
}

async function reread(api: PanelApi, id: string) {
  try {
    const { data } = await api.GET('/r/orders/{id}', { params: { path: { id } } });
    if (data) settle(data);
  } catch {
    /* the next sync fixes it */
  }
}

/**
 * «درخواست پیک دکون»: quote → warning dialog with the server's difference → explicit confirm → request.
 * A quote that expired meanwhile (409 QUOTE_EXPIRED) is fetched again and the warning shown anew.
 */
export async function requestLoghmechiCourier(id: string, api: PanelApi = panelApi()): Promise<void> {
  const store = useOrders.getState();
  if (store.busy[id]) return;
  store.setBusy(id, true);
  let quote: LoghmechiCourierQuote | undefined;
  try {
    const { data, error } = await api.POST('/r/orders/{id}/loghmechi-courier/quote', {
      params: { path: { id } },
    });
    if (error !== undefined || !data) {
      toast(businessError(error)?.message ?? RESCUE_FAILED, 'warn', TOAST_MS);
      void reread(api, id);
      return;
    }
    quote = data;
  } catch (e) {
    if (!showFullPageError(e, () => void requestLoghmechiCourier(id, api)))
      toast(RESCUE_FAILED, 'warn', TOAST_MS);
    return;
  } finally {
    useOrders.getState().setBusy(id, false);
  }

  const q = quote;
  let expired = false;
  askConfirm({
    title: `پیک ${BRAND.name} درخواست شود؟`,
    text: rescueWarning(q),
    confirmLabel: `می‌پذیرم، پیک ${BRAND.name} را بفرست`,
    tone: 'danger',
    onConfirm: async () => {
      try {
        const { data, error } = await api.POST('/r/orders/{id}/loghmechi-courier', {
          params: { path: { id } },
          body: { quoteId: q.quoteId, acknowledged: true },
        });
        if (error !== undefined || !data) {
          const b = businessError(error);
          if (b?.code === 'QUOTE_EXPIRED') {
            expired = true;
            return true;
          }
          toast(b?.message ?? RESCUE_FAILED, 'warn', TOAST_MS);
          void reread(api, id);
          return false;
        }
        settle(data);
        toast(RESCUE_DONE, 'info', TOAST_MS);
        return false;
      } catch {
        toast(RESCUE_FAILED, 'warn', TOAST_MS);
        return false;
      }
    },
    after: () => {
      // The price changed while the dialog was open: ask for a new one and show the warning again.
      if (expired) {
        toast('قیمت تغییر کرده است؛ مبلغ تازه را ببینید', 'info', TOAST_MS);
        void requestLoghmechiCourier(id, api);
      }
    },
  });
}
