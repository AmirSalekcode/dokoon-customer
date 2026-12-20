import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { Badge } from '@/components/library/Badge';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { formatMoney, toFaDigits } from '@/lib/format';
import { toast } from '@/ui/toast';
import type { components } from '../api/schema';
import { adminApi } from '../auth/session';
import { deliveryMethod, METHOD_LABEL } from '../orders/method';
import { OrderLink } from '../orders/OrderLink';
import { safeImageUrl } from '../pickers/safeImageUrl';
import s from '../restaurants/restaurants.module.css';
import { goUrl, pathOf, useAdminRouter } from '../router/router';
import { parseReply, ROLE_LABEL, TICKET_STATUS } from '../validation/ticket';
import m from './support.module.css';

type Detail = components['schemas']['AdminTicketDetail'];
const when = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  timeZone: 'Asia/Tehran',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});
const key = () => ({ 'Idempotency-Key': crypto.randomUUID() });

/**
 * One ticket (KAN-234): the conversation as plain text (never HTML), photos, internal notes, the order
 * summary with delivery method and payment beside it, reply, internal archive and the link to the order
 * (where the refund flow lives). Opening it moves «ثبت شد» to «در حال بررسی» on the server.
 */
export default function TicketDetailPage() {
  const id = useAdminRouter((st) => st.query.get('id')) ?? '';
  const [t, setT] = useState<Detail | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [noteError, setNoteError] = useState('');
  const [busy, setBusy] = useState(false);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    let live = true;
    adminApi()
      .GET('/admin/support/tickets/{id}', { params: { path: { id } } })
      .then(
        ({ data }) => {
          if (!live) return;
          setFailed(!data);
          if (data) setT(data);
        },
        () => live && setFailed(true),
      );
    return () => {
      live = false;
    };
  }, [id, attempt]);

  if (failed) return <ErrorState onRetry={reload} />;
  if (!t) return <LoadingState variant="list" rows={3} />;
  const st = TICKET_STATUS[t.status];

  async function send(e: FormEvent) {
    e.preventDefault();
    const r = parseReply(text);
    if (!r.ok) return setError(r.error);
    setError('');
    setBusy(true);
    try {
      const res = await adminApi().POST('/admin/support/tickets/{id}/messages', {
        params: { path: { id }, header: key() },
        body: { text: r.text },
      });
      if (!res.data) throw new Error('reply');
      setT(res.data);
      setText('');
      toast('پاسخ ارسال شد و به کاربر اعلان می‌رسد.', 'success');
    } catch {
      setError('پاسخ ارسال نشد؛ دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  }
  async function addNote(e: FormEvent) {
    e.preventDefault();
    const r = parseReply(note, 1000);
    if (!r.ok) return setNoteError(r.error);
    setNoteError('');
    try {
      const res = await adminApi().POST('/admin/support/tickets/{id}/notes', {
        params: { path: { id } },
        body: { text: r.text },
      });
      if (res.error) throw new Error('note');
      setNote('');
      reload();
    } catch {
      setNoteError('یادداشت ذخیره نشد؛ دوباره تلاش کنید.');
    }
  }
  async function archive(next: boolean) {
    try {
      await adminApi().POST('/admin/support/tickets/{id}/archive', {
        params: { path: { id } },
        body: { archived: next },
      });
      toast(next ? 'تیکت بایگانی شد.' : 'تیکت از بایگانی درآمد.', 'success');
      reload();
    } catch {
      toast('انجام نشد؛ دوباره تلاش کنید.', 'error');
    }
  }

  return (
    <section className={s.page}>
      <div className={m.actions}>
        <Button variant="secondary" onClick={() => goUrl(pathOf('tickets'))}>
          بازگشت به فهرست
        </Button>
        <h2>
          تیکت <bdi dir="ltr">{t.number}</bdi> · {t.requesterName}
        </h2>
        <Badge text={st.text} tone={st.tone} />
        {t.priority === 'ACTIVE_ORDER' ? <Badge text="سفارش در جریان" tone="red" /> : null}
      </div>
      <div className={m.layout}>
        <div className={s.page}>
          <ul className={m.thread} aria-label="گفتگو">
            {(t.messages ?? []).map((msg) => (
              <li
                key={msg.id}
                className={`${m.msg} ${msg.author === 'support' ? m.support : ''} ${msg.author === 'note' ? m.note : ''}`}
              >
                <span className={m.who}>
                  {msg.author === 'note'
                    ? 'یادداشت داخلی'
                    : msg.author === 'support'
                      ? 'پشتیبانی'
                      : ROLE_LABEL[t.requesterRole]}
                  {msg.authorName ? ` · ${msg.authorName}` : ''} · {when.format(Date.parse(msg.createdAt))}
                </span>
                {msg.text}
                {(msg.attachments ?? []).map((a) => {
                  const url = safeImageUrl(a.url);
                  return url ? <img key={a.id} className={m.photo} src={url} alt="عکس پیوست" /> : null;
                })}
              </li>
            ))}
          </ul>
          <form className={m.form} onSubmit={(e) => void send(e)} noValidate>
            <TextField
              label="پاسخ به کاربر"
              rows={4}
              value={text}
              onChange={setText}
              error={error}
              maxLength={2000}
            />
            <div className={m.actions}>
              <Button type="submit" loading={busy}>
                ارسال پاسخ
              </Button>
              <Button variant="ghost" onClick={() => void archive(!t.archived)}>
                {t.archived ? 'خارج کردن از بایگانی' : 'بایگانی'}
              </Button>
            </div>
          </form>
          <form className={m.form} onSubmit={(e) => void addNote(e)} noValidate>
            <TextField
              label="یادداشت داخلی (کاربر نمی‌بیند)"
              rows={2}
              value={note}
              onChange={setNote}
              error={noteError}
              maxLength={1000}
            />
            <Button type="submit" variant="secondary">
              ثبت یادداشت
            </Button>
          </form>
        </div>
        <aside className={m.side} aria-label="سفارش مرتبط">
          <h3>سفارش مرتبط</h3>
          {t.order && t.orderId ? (
            <>
              <p>
                سفارش {toFaDigits(t.order.number ?? '')} · {t.order.restaurantName}
              </p>
              <p>
                روش تحویل:{' '}
                {t.order.fulfillmentType
                  ? METHOD_LABEL[
                      deliveryMethod({
                        fulfillmentType: t.order.fulfillmentType,
                        deliveryProvider: t.order.deliveryProvider ?? null,
                      })
                    ]
                  : '—'}
              </p>
              <p>
                پرداخت: {t.order.payMethod === 'cash' ? 'نقدی' : 'آنلاین'} · {t.order.paymentStatus}
              </p>
              <p>مبلغ: {formatMoney(t.order.total ?? 0)}</p>
              <OrderLink id={t.orderId} label="رفتن به سفارش و بازپرداخت">
                رفتن به سفارش و بازپرداخت
              </OrderLink>
            </>
          ) : (
            <p>این تیکت به سفارشی وصل نیست.</p>
          )}
        </aside>
      </div>
    </section>
  );
}
