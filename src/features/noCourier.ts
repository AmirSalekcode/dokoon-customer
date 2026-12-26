import { useCallback, useRef, useState } from 'react';
import { newKey } from '@/api/idempotency';
import type { NoCourierOption, Order, OrderDispatch } from '@/api/types';
import { formatMoney } from '@/lib/format';
import { BRAND } from '@/brand';

/**
 * «پیکی پیدا نشد» (KAN-275, D-246, contract note 94). Shared by the customer app and the public site. Everything
 * that is a value comes from the server's `Order.dispatch` (state, options, delivery fee refund); the client only
 * words it. The waves, radii and seconds are admin settings and never reach the client.
 */
export interface NoCourierCopy {
  title: string;
  sub: string;
  detail: string;
  /** PICKUP and CANCEL change the order for good, so they ask once more. */
  confirm?: string;
}

/** The searching state: shown under the step bar while `dispatch.state` is SEARCHING. */
export const SEARCHING_TEXT =
  'پیک‌های نزدیک رستوران درخواست شما را می‌بینند؛ همین‌که یکی بپذیرد خبرتان می‌کنیم.';
export const COURIER_FOUND_TEXT = 'پیک پیدا شد؛ سفارش شما به‌زودی در راه است.';
export const NO_COURIER_TITLE = 'پیکی پیدا نشد';
export const NO_COURIER_SUB = 'هنوز هیچ پیکی سفارش شما را قبول نکرده است. خودتان تصمیم بگیرید:';
export const NO_COURIER_SUB_FAULT = `پیک رستوران برای این سفارش در دسترس نبود و پیک ${BRAND.name} هم هنوز پیدا نشده است. خودتان تصمیم بگیرید:`;

export const isSearching = (o: Pick<Order, 'dispatch'>) => o.dispatch?.state === 'SEARCHING';

/** The card shows only while the server says NOT_FOUND and sends options. */
export function noCourierOptions(o: Pick<Order, 'dispatch'>): NoCourierOption[] {
  const d = o.dispatch;
  return d?.state === 'NOT_FOUND' && d.options?.length ? d.options : [];
}

/** Wording of one option, from the server's refund amount and how the order is paid. */
export function optionCopy(
  option: NoCourierOption,
  d: Pick<OrderDispatch, 'deliveryFeeRefund'>,
  payMethod: Order['payMethod'],
): NoCourierCopy {
  switch (option) {
    case 'WAIT':
      return {
        title: 'منتظر می‌مانم',
        sub: 'جست‌وجو در کل شهر ادامه دارد',
        detail: 'به‌محض پیدا شدن پیک خبر می‌گیرید. هر وقت خواستید می‌توانید از همین‌جا تصمیم دیگری بگیرید.',
      };
    case 'PICKUP': {
      const fee = d.deliveryFeeRefund ?? 0;
      const where = payMethod === 'cash' ? 'از مبلغ هنگام تحویل کم می‌شود' : 'به همان کارت برمی‌گردد';
      return {
        title: 'خودم حضوری تحویل می‌گیرم',
        sub: fee > 0 ? `هزینه‌ی ارسال (${formatMoney(fee)}) ${where}` : 'بدون هزینه‌ی ارسال',
        detail: 'سفارش تبدیل به تحویل حضوری می‌شود و باید آن را از رستوران بگیرید.',
        confirm: 'سفارش به تحویل حضوری تبدیل می‌شود. ادامه می‌دهید؟',
      };
    }
    case 'CANCEL':
      return {
        title: 'لغو سفارش',
        sub: payMethod === 'cash' ? 'سفارش بدون هزینه لغو می‌شود' : 'کل مبلغ به همان کارت برمی‌گردد',
        detail: 'سفارش لغو می‌شود و این کار برگشت‌پذیر نیست.',
        confirm: 'سفارش لغو می‌شود. مطمئن هستید؟',
      };
  }
}

export type ChoiceOutcome = { ok: true } | { ok: false; code?: string; message?: string };
export type SubmitChoice = (choice: NoCourierOption, key: string) => Promise<ChoiceOutcome>;

/**
 * Sends the choice. One Idempotency-Key per choice until the server answers definitively, so a retry after a
 * timeout never applies it twice. 409 COURIER_FOUND closes the card (the order is reloaded and shows the courier).
 */
export function useNoCourierChoice(submit: SubmitChoice, onChanged: () => void) {
  const [busy, setBusy] = useState<NoCourierOption | null>(null);
  const [error, setError] = useState('');
  const [found, setFound] = useState(false);
  const keys = useRef(new Map<NoCourierOption, string>());
  const choose = useCallback(
    async (choice: NoCourierOption) => {
      setBusy(choice);
      setError('');
      const key = keys.current.get(choice) ?? newKey();
      keys.current.set(choice, key);
      try {
        const r = await submit(choice, key);
        if (r.ok) {
          keys.current.delete(choice);
          onChanged();
        } else if (r.code === 'COURIER_FOUND') {
          keys.current.delete(choice);
          setFound(true);
          onChanged();
        } else {
          if (r.code) keys.current.delete(choice);
          setError(r.message || 'انجام نشد؛ دوباره تلاش کنید.');
        }
      } catch {
        // Offline or a dropped request: keep the key, the same tap can be retried safely.
        setError('اتصال برقرار نشد. دوباره تلاش کنید.');
      } finally {
        setBusy(null);
      }
    },
    [submit, onChanged],
  );
  return { choose, busy, error, found };
}
