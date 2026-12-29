import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { Badge } from '@/components/library/Badge';
import { EmptyState } from '@/components/library/EmptyState';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { toFaDigits } from '@/lib/format';
import { toast } from '@/ui/toast';
import type { components } from '../api/schema';
import { adminApi, useAdminSession } from '../auth/session';
import { AdminDialog } from '../components/AdminDialog';
import d from '../components/AdminDialog.module.css';
import { jalaliDayText } from '../marketing/dayText';
import m from '../marketing/marketing.module.css';
import s from '../restaurants/restaurants.module.css';
import { useCursorList } from '../table/useCursorList';

type Review = components['schemas']['ReviewQueueItem'];
type Status = Review['status'];
type Decision = components['schemas']['FoodReviewDecision']['decision'];
type Moderation = components['schemas']['ReviewModeration'];
const STATUS: Record<Status, string> = {
  pending: 'منتظر بررسی',
  approved: 'منتشر شده',
  rejected: 'رد شده',
  removed: 'حذف شده',
};
const DECISION: Record<Decision, string> = {
  approve: 'تأیید و انتشار',
  reject: 'رد نظر',
  remove: 'حذف نظر',
};
const CHOICES: Record<Status, readonly Decision[]> = {
  pending: ['approve', 'reject'],
  approved: ['remove'],
  rejected: [],
  removed: [],
};

function DecisionDialog(props: {
  review: Review;
  decision: Decision;
  onDone: () => void;
  onClose: () => void;
}) {
  const [key] = useState(() => crypto.randomUUID());
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!reason.trim()) return setError('دلیل را بنویسید.');
    setBusy(true);
    try {
      const { response, error: problem } = await adminApi().POST('/admin/reviews/{id}/decision', {
        params: { path: { id: props.review.id }, header: { 'Idempotency-Key': key } },
        body: { decision: props.decision, reason: reason.trim() },
      });
      if (!response.ok) return setError(problem?.message ?? 'ثبت نشد؛ دوباره تلاش کنید.');
      toast('تصمیم ثبت شد.', 'success');
      props.onDone();
    } catch {
      setError('ثبت نشد؛ دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <AdminDialog title={DECISION[props.decision]} onClose={props.onClose}>
      <form className={d.form} onSubmit={submit} noValidate autoComplete="off">
        <p className={d.text}>«{props.review.text || 'بدون متن'}»</p>
        <TextField
          label="دلیل"
          maxLength={500}
          value={reason}
          onChange={(v) => {
            setReason(v);
            setError('');
          }}
          error={error || undefined}
        />
        <div className={d.actions}>
          <Button variant="secondary" onClick={props.onClose}>
            انصراف
          </Button>
          <Button type="submit" variant={props.decision === 'approve' ? 'primary' : 'danger'} disabled={busy}>
            {DECISION[props.decision]}
          </Button>
        </div>
      </form>
    </AdminDialog>
  );
}

/** Auto-publish switch and the words that send a review to the queue (super only). */
function ModerationCard() {
  const [saved, setSaved] = useState<Moderation | null>(null);
  const [auto, setAuto] = useState(true);
  const [words, setWords] = useState('');
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const show = (x: Moderation) => {
    setSaved(x);
    setAuto(x.autoApproveDeliveredOrders);
    setWords(x.bannedWords.join('\n'));
  };
  const load = useCallback(async () => {
    const { data } = await adminApi()
      .GET('/admin/settings/review-moderation')
      .catch(() => ({ data: undefined }));
    setFailed(!data);
    if (data) show(data);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load of the card
    void load();
  }, [load]);
  if (failed) return <ErrorState onRetry={() => void load()} />;
  if (!saved) return <LoadingState variant="list" rows={1} />;
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const bannedWords = [...new Set(words.split(/[\n،,]/).map((w) => w.trim()))].filter(Boolean);
    if (bannedWords.some((w) => w.length > 64)) return setError('هر کلمه حداکثر ۶۴ حرف باشد.');
    setBusy(true);
    setError('');
    try {
      const { data, error: problem } = await adminApi().PUT('/admin/settings/review-moderation', {
        params: { header: { 'Idempotency-Key': crypto.randomUUID() } },
        body: { autoApproveDeliveredOrders: auto, bannedWords },
      });
      if (!data) return setError(problem?.message ?? 'ذخیره نشد؛ دوباره تلاش کنید.');
      show(data);
      toast('قانون نظرها ذخیره شد.', 'success');
    } catch {
      setError('ذخیره نشد؛ دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className={m.card} onSubmit={save} noValidate>
      <label>
        <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> انتشار خودکار نظرِ
        سفارش‌های تحویل‌شده
      </label>
      <TextField
        label="کلمه‌های ممنوع (هر خط یک کلمه)"
        hint="نظری که این کلمه‌ها را داشته باشد منتشر نمی‌شود و به صف بررسی می‌آید."
        rows={4}
        value={words}
        onChange={setWords}
      />
      {error ? (
        <p className={m.err} role="alert">
          {error}
        </p>
      ) : null}
      <div className={m.actions}>
        <Button type="submit" disabled={busy}>
          ذخیره
        </Button>
      </div>
    </form>
  );
}

/** «نظر مشتری‌ها» (D-262): the queue of food reviews and what may be published without a check. */
export default function ReviewsPage() {
  const isSuper = useAdminSession((st) => st.me?.role === 'super');
  const [status, setStatus] = useState<Status>('pending');
  const [ask, setAsk] = useState<{ review: Review; decision: Decision } | null>(null);
  const load = useCallback(
    async (cursor?: string) =>
      (await adminApi().GET('/admin/reviews', { params: { query: { status, cursor, limit: 20 } } })).data,
    [status],
  );
  const { items, next, failed, reload, more } = useCursorList<Review>(load);

  return (
    <section className={s.page}>
      {isSuper ? <ModerationCard /> : null}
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
        <EmptyState title="نظری در این وضعیت نیست" level={2} />
      ) : (
        <div className={m.scroll}>
          <table className={m.table} aria-label="نظر مشتری‌ها">
            <thead>
              <tr>
                <th>تاریخ</th>
                <th>امتیاز</th>
                <th>متن</th>
                <th>وضعیت</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {items.map((r) => (
                <tr key={r.id}>
                  <td>{jalaliDayText(r.submittedAt.slice(0, 10))}</td>
                  <td>{toFaDigits(r.rating)}</td>
                  <td>
                    <bdi>{r.text || '—'}</bdi>
                  </td>
                  <td>
                    <Badge text={STATUS[r.status]} tone={r.status === 'pending' ? 'red' : 'ink'} />
                  </td>
                  <td>
                    <div className={m.actions}>
                      {CHOICES[r.status].map((decision) => (
                        <Button
                          key={decision}
                          variant={decision === 'approve' ? 'primary' : 'ghost'}
                          onClick={() => setAsk({ review: r, decision })}
                        >
                          {DECISION[decision]}
                        </Button>
                      ))}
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
      {ask ? (
        <DecisionDialog
          {...ask}
          onClose={() => setAsk(null)}
          onDone={() => {
            setAsk(null);
            reload();
          }}
        />
      ) : null}
    </section>
  );
}
