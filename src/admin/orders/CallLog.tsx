import { useState, type FormEvent } from 'react';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { toast } from '@/ui/toast';
import { adminApi } from '../auth/session';
import { toFaDigits } from '@/lib/format';
import { CALL_OUTCOME_LABEL, CALL_PARTY_LABEL, type OrderDetail } from './detail';
import s from './OrderDetailPage.module.css';

type Party = keyof typeof CALL_PARTY_LABEL;
type Outcome = keyof typeof CALL_OUTCOME_LABEL;
export const NOTE_MAX = 500;

const when = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  timeZone: 'Asia/Tehran',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

/** Call log of one order: an outcome from the fixed list and a plain-text note (shown as text, never markup). */
export function CallLog({
  orderId,
  entries,
  onAdded,
}: {
  orderId: string;
  entries: OrderDetail['callLog'];
  onAdded: () => void;
}) {
  const [party, setParty] = useState<Party>('CUSTOMER');
  const [outcome, setOutcome] = useState<Outcome | ''>('');
  const [note, setNote] = useState('');
  const [errs, setErrs] = useState<{ outcome?: string; note?: string }>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const next: typeof errs = {};
    if (!outcome) next.outcome = 'نتیجه‌ی تماس را انتخاب کنید.';
    const text = note.trim();
    if (!text) next.note = 'یادداشت تماس را بنویسید.';
    else if (text.length > NOTE_MAX) next.note = `یادداشت حداکثر ${toFaDigits(NOTE_MAX)} نویسه است.`;
    setErrs(next);
    if (next.outcome || next.note || !outcome) return;
    setBusy(true);
    try {
      const { response } = await adminApi().POST('/admin/orders/{id}/calls', {
        params: { path: { id: orderId }, header: { 'Idempotency-Key': crypto.randomUUID() } },
        body: { party, outcome, note: text },
      });
      if (!response.ok) return toast('ثبت تماس انجام نشد؛ دوباره تلاش کنید.', 'error');
      setNote('');
      setOutcome('');
      onAdded();
    } catch {
      toast('اتصال برقرار نشد؛ دوباره تلاش کنید.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={s.card} aria-labelledby="calls-h">
      <h3 id="calls-h">گزارش تماس‌ها</h3>
      {entries.length ? (
        <ul className={s.calls} aria-label="تماس‌های ثبت‌شده">
          {entries.map((c) => (
            <li key={c.id} className={s.call}>
              <b>
                {CALL_PARTY_LABEL[c.party]} · {CALL_OUTCOME_LABEL[c.outcome]}
              </b>{' '}
              <span className={s.small}>
                {c.admin} · {when.format(Date.parse(c.at))}
              </span>
              <p className={s.note}>{c.note}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className={s.small}>هنوز تماسی ثبت نشده است.</p>
      )}
      <form className={s.form} onSubmit={submit} noValidate>
        <select
          className={s.sel}
          aria-label="تماس با"
          value={party}
          onChange={(e) => setParty(e.target.value as Party)}
        >
          {(Object.keys(CALL_PARTY_LABEL) as Party[]).map((p) => (
            <option key={p} value={p}>
              {CALL_PARTY_LABEL[p]}
            </option>
          ))}
        </select>
        <select
          className={s.sel}
          aria-label="نتیجه‌ی تماس"
          aria-invalid={!!errs.outcome}
          value={outcome}
          onChange={(e) => {
            setOutcome(e.target.value as Outcome | '');
            setErrs((x) => ({ ...x, outcome: undefined }));
          }}
        >
          <option value="">نتیجه‌ی تماس…</option>
          {(Object.keys(CALL_OUTCOME_LABEL) as Outcome[]).map((o) => (
            <option key={o} value={o}>
              {CALL_OUTCOME_LABEL[o]}
            </option>
          ))}
        </select>
        {errs.outcome ? (
          <p className={s.err} role="alert">
            {errs.outcome}
          </p>
        ) : null}
        <TextField
          label="یادداشت (متن ساده)"
          rows={3}
          value={note}
          onChange={(v) => {
            setNote(v);
            setErrs((x) => ({ ...x, note: undefined }));
          }}
          error={errs.note}
          maxLength={NOTE_MAX + 50}
        />
        <Button type="submit" variant="secondary" disabled={busy}>
          ثبت تماس
        </Button>
      </form>
    </section>
  );
}
