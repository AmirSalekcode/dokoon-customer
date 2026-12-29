import { useCallback, useState, type FormEvent } from 'react';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { Badge } from '@/components/library/Badge';
import { EmptyState } from '@/components/library/EmptyState';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { formatMoney } from '@/lib/format';
import { toast } from '@/ui/toast';
import type { components } from '../api/schema';
import { adminApi } from '../auth/session';
import { AdminDialog } from '../components/AdminDialog';
import d from '../components/AdminDialog.module.css';
import { jalaliDayText } from '../marketing/dayText';
import m from '../marketing/marketing.module.css';
import { OrderLink } from '../orders/OrderLink';
import { useCursorList } from '../table/useCursorList';
import { PaymentTabs } from './PaymentTabs';
import s from './payments.module.css';

type Refund = components['schemas']['RefundQueueItem'];
type Status = Refund['status'];
const STATUS: Record<Status, string> = {
  manual_required: 'منتظر واریز دستی',
  pending: 'در حال انجام',
  succeeded: 'انجام شد',
  failed: 'ناموفق',
};
const open = (r: Refund) => r.status === 'pending' || r.status === 'manual_required';

/** Records the bank's reference of a refund that was paid outside the panel. */
function CompleteDialog(props: { refund: Refund; onDone: () => void; onClose: () => void }) {
  const [reference, setReference] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const bankReference = reference.trim();
    if (bankReference.length < 4) return setError('شماره‌ی پیگیری بانک را کامل بنویسید.');
    setBusy(true);
    try {
      const { data, error: problem } = await adminApi().POST('/admin/payments/refunds/{id}/complete', {
        params: { path: { id: props.refund.id } },
        body: { bankReference },
      });
      if (!data) return setError(problem?.message ?? 'ثبت نشد؛ دوباره تلاش کنید.');
      toast('بازپرداخت ثبت شد.', 'success');
      props.onDone();
    } catch {
      setError('ثبت نشد؛ دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <AdminDialog title="ثبت بازپرداخت انجام‌شده" onClose={props.onClose}>
      <form className={d.form} onSubmit={submit} noValidate autoComplete="off">
        <p className={d.text}>
          اول {formatMoney(props.refund.amount)} را از درگاه یا بانک به کارت مشتری برگردانید، بعد شماره‌ی
          پیگیری آن را اینجا ثبت کنید. ثبت قابل برگشت نیست.
        </p>
        <TextField
          label="شماره‌ی پیگیری بانک"
          ltr
          maxLength={64}
          value={reference}
          onChange={(v) => {
            setReference(v);
            setError('');
          }}
          error={error || undefined}
        />
        <div className={d.actions}>
          <Button variant="secondary" onClick={props.onClose}>
            انصراف
          </Button>
          <Button type="submit" disabled={busy}>
            ثبت بازپرداخت
          </Button>
        </div>
      </form>
    </AdminDialog>
  );
}

/** «بازپرداخت‌ها» (D-262): refunds are paid by hand (D-259); this is the to-do list and its record. */
export default function RefundsPage() {
  const [status, setStatus] = useState<Status>('manual_required');
  const [target, setTarget] = useState<Refund | null>(null);
  const load = useCallback(
    async (cursor?: string) =>
      (await adminApi().GET('/admin/payments/refunds', { params: { query: { status, cursor } } })).data,
    [status],
  );
  const { items, next, failed, reload, more } = useCursorList<Refund>(load);

  return (
    <section className={s.page}>
      <PaymentTabs current="refunds" />
      <div className={m.row}>
        <label>
          وضعیت{' '}
          <select value={status} onChange={(e) => setStatus(e.target.value as Status)}>
            {(Object.keys(STATUS) as Status[]).map((k) => (
              <option key={k} value={k}>
                {STATUS[k]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {failed ? (
        <ErrorState onRetry={reload} />
      ) : !items ? (
        <LoadingState variant="list" rows={3} />
      ) : items.length === 0 ? (
        <EmptyState title="بازپرداختی در این وضعیت نیست" level={2} />
      ) : (
        <div className={m.scroll}>
          <table className={m.table} aria-label="بازپرداخت‌ها">
            <thead>
              <tr>
                <th>تاریخ</th>
                <th>مبلغ</th>
                <th>علت</th>
                <th>وضعیت</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {items.map((r) => (
                <tr key={r.id}>
                  <td>{jalaliDayText(r.createdAt.slice(0, 10))}</td>
                  <td>{formatMoney(r.amount)}</td>
                  <td>
                    <bdi>{r.reason}</bdi>
                  </td>
                  <td>
                    <Badge text={STATUS[r.status]} tone={r.status === 'failed' ? 'red' : 'ink'} />
                  </td>
                  <td>
                    <div className={m.actions}>
                      <OrderLink id={r.orderId} label="دیدن سفارش این بازپرداخت">
                        سفارش
                      </OrderLink>
                      {open(r) ? <Button onClick={() => setTarget(r)}>ثبت انجام</Button> : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {next && !failed ? (
        <Button variant="secondary" onClick={more}>
          نمایش بیشتر
        </Button>
      ) : null}
      {target ? (
        <CompleteDialog
          refund={target}
          onClose={() => setTarget(null)}
          onDone={() => {
            setTarget(null);
            reload();
          }}
        />
      ) : null}
    </section>
  );
}
