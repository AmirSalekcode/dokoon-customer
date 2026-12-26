import { useEffect, useState } from 'react';
import { Button } from '@/components/base/Button';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { formatMoney } from '@/lib/format';
import { panelApi } from '../../api/client';
import {
  consumeDebtReturn,
  onDebtReturn,
  redirectGateway,
  type DebtGateway,
  type DebtReturn,
} from '../../reports/debtPay';
import { debtView } from '../../reports/finance';
import { useReports } from '../../state/reports';
import s from './reports.module.css';
import { BRAND } from '@/brand';

const RETURN_TEXT: Record<DebtReturn, { tone: 'ok' | 'bad'; text: string }> = {
  ok: { tone: 'ok', text: 'پرداخت بدهی انجام شد. مانده‌ی بدهی به‌روز شد.' },
  fail: { tone: 'bad', text: 'پرداخت انجام نشد. مبلغی از حساب شما کم نشده؛ دوباره تلاش کنید.' },
  cancel: { tone: 'bad', text: 'پرداخت لغو شد. بدهی شما تغییری نکرد.' },
};

/** The gateway used by «پرداخت بدهی» (tests replace it). */
let gateway: DebtGateway = redirectGateway;
export const setDebtGateway = (g: DebtGateway) => {
  gateway = g;
};

/**
 * Debt to Dokoon (KAN-266, D-210, D-219): balance (server number), warning at 80 percent of the cap, a banner
 * when the cap turns cash off for new orders, how the last settlements offset it, and online payment through
 * the server-created gateway payment. `debt.updated` replaces the balance live.
 */
export function DebtCard() {
  const load = useReports((st) => st.debt);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<DebtReturn | 'error' | null>(null);

  useEffect(() => {
    const back = consumeDebtReturn();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the gateway return in the address
    if (back) setResult(back);
    void useReports.getState().loadDebt();
    // The Android app may receive the gateway return while this card is already open (deep link).
    return onDebtReturn((r) => {
      setResult(r);
      void useReports.getState().loadDebt();
    });
  }, []);

  const d = load.data;
  if (!d && load.status === 'error')
    return <ErrorState text="بدهی دریافت نشد." onRetry={() => void useReports.getState().loadDebt()} />;
  if (!d) return <LoadingState variant="list" rows={1} />;
  const v = debtView(d);

  const pay = async () => {
    if (busy) return;
    setBusy(true);
    setResult(null);
    try {
      // The amount is the server's current balance (never typed or computed here).
      const { data, error } = await panelApi().POST('/r/debt/payment', { body: { amount: d.outstanding } });
      if (error !== undefined || !data) throw error ?? new Error('payment');
      const out = await gateway.open(data);
      if (out !== 'redirected') {
        setResult(out);
        await useReports.getState().loadDebt();
      }
    } catch {
      setResult('error');
      void useReports.getState().loadDebt();
    } finally {
      setBusy(false);
    }
  };

  const shown = result && result !== 'error' ? RETURN_TEXT[result] : null;
  return (
    <section className={s.section} aria-labelledby="rep-debt" data-testid="debt-card">
      <h2 id="rep-debt" className={s.sh}>
        بدهی به {BRAND.name}
      </h2>
      {v.banner ? (
        <p role="alert" className={v.banner.tone === 'capped' ? s.bannerCap : s.warn}>
          {v.banner.text}
        </p>
      ) : null}
      {shown ? (
        <p role="status" className={shown.tone === 'ok' ? s.note : s.warn}>
          {shown.text}
        </p>
      ) : null}
      {result === 'error' ? (
        <p role="alert" className={s.warn}>
          پرداخت شروع نشد. دوباره تلاش کنید.
        </p>
      ) : null}
      <div className={`${s.card} ${s.debtBox}`}>
        <dl className={s.debtList}>
          <div>
            <dt>بدهی فعلی</dt>
            <dd>{v.outstanding}</dd>
          </div>
          {v.cap ? (
            <div>
              <dt>سقف بدهی</dt>
              <dd>{v.cap}</dd>
            </div>
          ) : null}
        </dl>
        <p className={s.note}>
          نقدی که خودِ رستوران از مشتری می‌گیرد (پیک رستوران یا مراجعهٔ حضوری) سهم {BRAND.name} را بدهکار می‌کند
          و در تسویه‌ی بعدی کم می‌شود.
        </p>
        {v.offsets.length ? (
          <ul className={s.offsets} aria-label="کسر بدهی در تسویه‌های اخیر">
            {v.offsets.map((o) => (
              <li key={`${o.settlementId}-${o.at}`}>
                <span>کسر در تسویه · {o.at}</span>
                <b>{o.amount}</b>
              </li>
            ))}
          </ul>
        ) : null}
        {v.canPay ? (
          <Button
            block
            loading={busy}
            aria-label={`پرداخت بدهی ${formatMoney(d.outstanding)}`}
            onClick={() => void pay()}
          >
            پرداخت بدهی
          </Button>
        ) : null}
      </div>
    </section>
  );
}
