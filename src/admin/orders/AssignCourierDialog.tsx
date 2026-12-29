import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/base/Button';
import { toast } from '@/ui/toast';
import { adminApi } from '../auth/session';
import { AdminDialog } from '../components/AdminDialog';
import d from '../components/AdminDialog.module.css';
import type { components } from '../api/schema';
import s from './OrderDetailPage.module.css';

type Courier = components['schemas']['AdminCourierRow'];

/**
 * «تعیین / تغییر پیک» of a LOGHMECHI order: the city's online couriers. 409 means another courier accepted
 * meanwhile: say so and load the order again (the dialog closes).
 */
export function AssignCourierDialog(props: {
  orderId: string;
  current: string | null;
  onDone: () => void;
  onClose: () => void;
}) {
  const { orderId, current, onDone, onClose } = props;
  const [key] = useState(() => crypto.randomUUID());
  const [couriers, setCouriers] = useState<Courier[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [pick, setPick] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);

  useEffect(() => {
    let live = true;
    adminApi()
      .GET('/admin/couriers', { params: { query: { status: 'online', pageSize: 100 } } })
      .then(
        ({ data }) => live && (data ? setCouriers(data.items) : setFailed(true)),
        () => live && setFailed(true),
      );
    return () => {
      live = false;
    };
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (sending.current) return;
    if (!pick) return setErr('یک پیک را انتخاب کنید.');
    sending.current = true;
    setBusy(true);
    try {
      const { response, error } = await adminApi().PUT('/admin/orders/{id}/courier', {
        params: { path: { id: orderId }, header: { 'Idempotency-Key': key } },
        body: { courierId: pick },
      });
      if (response.ok) {
        toast('پیک سفارش تعیین شد.', 'success');
        return onDone();
      }
      if (response.status === 409) {
        toast('پیک دیگری قبول کرد؛ سفارش دوباره بارگذاری شد.', 'error');
        return onDone();
      }
      setErr((error as { message?: string } | undefined)?.message ?? 'انجام نشد؛ دوباره تلاش کنید.');
    } catch {
      setErr('اتصال برقرار نشد؛ دوباره تلاش کنید.');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <AdminDialog title={current ? 'تغییر پیک سفارش' : 'تعیین پیک سفارش'} onClose={busy ? undefined : onClose}>
      <form className={d.form} onSubmit={submit} noValidate>
        {failed ? <p className={s.err}>فهرست پیک‌ها بارگذاری نشد.</p> : null}
        {couriers === null && !failed ? <p className={d.text}>در حال بارگذاری پیک‌های آنلاین…</p> : null}
        {couriers?.length === 0 ? <p className={d.text}>الان پیک آنلاینی در این شهر نیست.</p> : null}
        {couriers?.length ? (
          <fieldset className={s.pick}>
            <legend className={d.text}>پیک‌های آنلاین شهر</legend>
            {couriers.map((c) => (
              <label key={c.id}>
                <input
                  type="radio"
                  name="courier"
                  value={c.id}
                  checked={pick === c.id}
                  onChange={() => {
                    setPick(c.id);
                    setErr('');
                  }}
                />
                {c.name}
              </label>
            ))}
          </fieldset>
        ) : null}
        {err ? (
          <p className={s.err} role="alert">
            {err}
          </p>
        ) : null}
        <div className={d.actions}>
          <Button type="submit" disabled={busy || !couriers?.length}>
            {busy ? 'در حال ثبت…' : 'تعیین پیک'}
          </Button>
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            انصراف
          </Button>
        </div>
      </form>
    </AdminDialog>
  );
}
