import { useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { toast } from '@/ui/toast';
import type { components } from '../api/schema';
import { adminApi } from '../auth/session';
import { AdminDialog } from '../components/AdminDialog';
import d from '../components/AdminDialog.module.css';
import { safeImageUrl } from '../pickers/safeImageUrl';
import s from '../restaurants/restaurants.module.css';
import { DataTable, type Column } from '../table/DataTable';
import type { ListQuery, ListQueryConfig } from '../table/listQuery';
import { useListData, useListQuery } from '../table/useList';
import { REJECT_MAX, rejectReasonSchema } from '../validation/request';
import { ReviewTabs } from './ReviewTabs';
import r from './review.module.css';

type Row = components['schemas']['DishPhoto'];

export const PHOTOS_QUERY: ListQueryConfig = {};

async function load(q: ListQuery, signal: AbortSignal) {
  const { data } = await adminApi().GET('/admin/dish-photos', {
    params: { query: { page: q.page, pageSize: q.size } },
    signal,
  });
  if (!data) throw new Error('photos');
  return { items: data.items, total: data.total };
}

const COLUMNS: readonly Column<Row>[] = [
  {
    key: 'photoUrl',
    label: 'عکس',
    mobile: 'secondary',
    render: (x) => {
      const src = safeImageUrl(x.photoUrl);
      return src ? (
        <img className={r.thumb} src={src} alt={`عکس ${x.dishName}`} referrerPolicy="no-referrer" />
      ) : (
        '—'
      );
    },
  },
  { key: 'dishName', label: 'غذا', mobile: 'primary', render: (x) => <strong>{x.dishName}</strong> },
  { key: 'restaurantName', label: 'رستوران', mobile: 'secondary' },
  { key: 'submittedAt', label: 'زمان', format: 'datetime', mobile: 'secondary' },
];

/** Approve a photo, or reject it with the reason the restaurant will see. One Idempotency-Key per open dialog. */
function PhotoDecisionDialog(props: {
  photo: Row;
  reject: boolean;
  onDone: () => void;
  onClose: () => void;
}) {
  const { photo, reject, onDone, onClose } = props;
  const [key] = useState(() => crypto.randomUUID());
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (sending.current) return;
    let body: components['schemas']['PhotoDecision'] = { decision: 'APPROVE' };
    if (reject) {
      const res = rejectReasonSchema.safeParse(reason);
      if (!res.success) return setError(res.error.issues[0].message);
      body = { decision: 'REJECT', reason: res.data };
    }
    sending.current = true;
    setBusy(true);
    try {
      const { response, error: problem } = await adminApi().POST('/admin/dish-photos/{id}/decision', {
        params: { path: { id: photo.id }, header: { 'Idempotency-Key': key } },
        body,
      });
      if (response.ok) {
        toast(reject ? 'عکس رد شد.' : 'عکس تأیید شد و نمایش داده می‌شود.', 'success');
        return onDone();
      }
      setError(
        response.status === 409
          ? 'این عکس قبلاً بررسی شده است؛ فهرست را دوباره بارگذاری کنید.'
          : ((problem as { message?: string } | undefined)?.message ?? 'انجام نشد؛ دوباره تلاش کنید.'),
      );
    } catch {
      setError('اتصال برقرار نشد؛ دوباره تلاش کنید.');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <AdminDialog
      title={`${reject ? 'رد' : 'تأیید'} عکس ${photo.dishName}`}
      onClose={busy ? undefined : onClose}
    >
      <form className={d.form} onSubmit={submit} noValidate>
        <p className={d.text}>
          {reject
            ? 'دلیل رد به رستوران نمایش داده می‌شود و عکس پیش‌فرض می‌ماند.'
            : 'عکس از این پس به مشتری‌ها نمایش داده می‌شود.'}
        </p>
        {reject ? (
          <TextField
            label="دلیل رد"
            rows={3}
            value={reason}
            maxLength={REJECT_MAX}
            onChange={(v) => {
              setReason(v);
              setError(undefined);
            }}
            error={error}
          />
        ) : error ? (
          <p className={d.text} role="alert">
            {error}
          </p>
        ) : null}
        <div className={d.actions}>
          <Button variant="secondary" type="button" onClick={onClose} disabled={busy}>
            انصراف
          </Button>
          <Button type="submit" variant={reject ? 'danger' : 'primary'} disabled={busy}>
            {reject ? 'رد عکس' : 'تأیید عکس'}
          </Button>
        </div>
      </form>
    </AdminDialog>
  );
}

/** «عکس غذاها» (KAN-227): photos waiting for review; city admins see their own city only (server). */
export default function DishPhotosPage() {
  const [query, setQuery] = useListQuery(PHOTOS_QUERY);
  const { status, rows, total, retry } = useListData(load, query);
  const [ask, setAsk] = useState<{ photo: Row; reject: boolean } | null>(null);
  return (
    <section className={s.page}>
      <ReviewTabs current="photos" />
      <p className={s.sub}>عکس غذایی که رستوران تازه بارگذاری کرده، پیش از نمایش به مشتری بررسی می‌شود.</p>
      <DataTable
        label="عکس غذاها"
        columns={COLUMNS}
        rows={rows}
        total={total}
        status={status}
        rowKey={(x) => x.id}
        query={query}
        onQuery={setQuery}
        onRetry={retry}
        empty={{ title: 'عکسی منتظر بررسی نیست', text: 'همه‌ی عکس‌ها بررسی شده‌اند.' }}
        actions={(x) => (
          <>
            <Button
              aria-label={`تأیید عکس ${x.dishName}`}
              onClick={() => setAsk({ photo: x, reject: false })}
            >
              تأیید
            </Button>
            <Button
              variant="danger"
              aria-label={`رد عکس ${x.dishName}`}
              onClick={() => setAsk({ photo: x, reject: true })}
            >
              رد
            </Button>
          </>
        )}
      />
      {ask ? (
        <PhotoDecisionDialog
          photo={ask.photo}
          reject={ask.reject}
          onClose={() => setAsk(null)}
          onDone={() => {
            setAsk(null);
            retry();
          }}
        />
      ) : null}
    </section>
  );
}
