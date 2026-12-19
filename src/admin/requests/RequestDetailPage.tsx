import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError } from '@/api/errors';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { Badge } from '@/components/library/Badge';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { toast } from '@/ui/toast';
import type { components } from '../api/schema';
import { adminApi } from '../auth/session';
import { AdminDialog } from '../components/AdminDialog';
import d from '../components/AdminDialog.module.css';
import s from '../restaurants/restaurants.module.css';
import { goUrl, pathOf, useAdminRouter } from '../router/router';
import { isOffline } from '../table/useList';
import { REJECT_MAX, rejectReasonSchema } from '../validation/request';
import { DocumentViewer } from './DocumentViewer';
import r from './requests.module.css';

type Req = components['schemas']['RegistrationRequest'];
type Doc = components['schemas']['RegistrationDocument'];

const STATUS = {
  PENDING: { text: 'در انتظار بررسی', tone: 'amber' },
  APPROVED: { text: 'تأیید شد', tone: 'ink' },
  REJECTED: { text: 'رد شد', tone: 'red' },
} as const;

/** Approve, or reject with the reason that is sent to the applicant. One Idempotency-Key per open dialog. */
function DecisionDialog(props: { req: Req; reject: boolean; onDone: () => void; onClose: () => void }) {
  const { req, reject, onDone, onClose } = props;
  const [key] = useState(() => crypto.randomUUID());
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (sending.current) return;
    let body: components['schemas']['RegistrationDecision'] = { decision: 'APPROVE' };
    if (reject) {
      const res = rejectReasonSchema.safeParse(reason);
      if (!res.success) return setError(res.error.issues[0].message);
      body = { decision: 'REJECT', reason: res.data };
    }
    sending.current = true;
    setBusy(true);
    try {
      const { response, error: problem } = await adminApi().POST(
        '/admin/registration-requests/{id}/decision',
        { params: { path: { id: req.id }, header: { 'Idempotency-Key': key } }, body },
      );
      if (response.ok) {
        toast(reject ? 'درخواست رد شد و دلیل برای متقاضی ارسال می‌شود.' : 'درخواست تأیید شد.', 'success');
        return onDone();
      }
      setError(
        response.status === 409
          ? 'این درخواست قبلاً بررسی شده است؛ صفحه را دوباره بارگذاری کنید.'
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
    <AdminDialog title={`${reject ? 'رد' : 'تأیید'} ${req.name}`} onClose={busy ? undefined : onClose}>
      <form className={d.form} onSubmit={submit} noValidate>
        <p className={d.text}>
          {reject ? 'دلیل رد برای متقاضی ارسال می‌شود.' : 'حساب فعال می‌شود و به متقاضی پیامک می‌رسد.'}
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
            {reject ? 'رد درخواست' : 'تأیید و فعال‌سازی'}
          </Button>
        </div>
      </form>
    </AdminDialog>
  );
}

/** One registration request (KAN-225): applicant, data-driven documents with a signed-URL viewer, decision. */
export default function RequestDetailPage() {
  const id = useAdminRouter((st) => st.query.get('id')) ?? '';
  const [state, setState] = useState<
    { kind: 'loading' } | { kind: 'error' | 'offline' | 'missing' } | { kind: 'ready'; req: Req }
  >({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [viewing, setViewing] = useState<Doc | null>(null);
  const [deciding, setDeciding] = useState<'approve' | 'reject' | null>(null);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    const ctl = new AbortController();
    adminApi()
      .GET('/admin/registration-requests/{id}', { params: { path: { id } }, signal: ctl.signal })
      .then(
        ({ data }) =>
          !ctl.signal.aborted && setState(data ? { kind: 'ready', req: data } : { kind: 'error' }),
        (e: unknown) => {
          if (ctl.signal.aborted) return;
          if (e instanceof ApiError && e.status === 404) setState({ kind: 'missing' });
          else setState({ kind: isOffline(e) ? 'offline' : 'error' });
        },
      );
    return () => ctl.abort();
  }, [id, attempt]);

  if (state.kind === 'loading') return <LoadingState variant="list" />;
  const listPath = pathOf(
    state.kind === 'ready' && state.req.kind === 'COURIER' ? 'courierRequests' : 'restaurantRequests',
  );
  const back = (
    <a
      className={s.link}
      href={listPath}
      onClick={(e) => {
        e.preventDefault();
        goUrl(listPath);
      }}
    >
      بازگشت به درخواست‌ها
    </a>
  );
  if (state.kind === 'missing')
    return (
      <section className={s.page}>
        <p>درخواستی با این نشانی پیدا نشد یا به آن دسترسی ندارید.</p>
        {back}
      </section>
    );
  if (state.kind !== 'ready')
    return (
      <ErrorState
        text={state.kind === 'offline' ? 'به اینترنت وصل نیستید. اتصال را بررسی کنید.' : undefined}
        onRetry={reload}
      />
    );

  const { req } = state;
  const st = STATUS[req.status];
  return (
    <section className={s.page}>
      {back}
      <div className={s.head}>
        <h2>{req.name}</h2>
        <Badge text={st.text} tone={st.tone} />
        {req.status === 'PENDING' ? (
          <>
            <Button variant="danger" onClick={() => setDeciding('reject')}>
              رد درخواست
            </Button>
            <Button onClick={() => setDeciding('approve')}>تأیید و فعال‌سازی</Button>
          </>
        ) : null}
      </div>
      <p className={s.note}>
        {req.kind === 'RESTAURANT' ? 'درخواست ثبت رستوران' : 'درخواست ثبت پیک'}. مدارک در فضای خصوصی نگهداری
        می‌شوند و فقط با لینک امضاشده‌ی کوتاه‌مدت باز می‌شوند. هر مشاهده در گزارش فعالیت ثبت می‌شود.
      </p>
      {req.status === 'REJECTED' && req.rejectReason ? (
        <p className={r.reject}>دلیل رد: {req.rejectReason}</p>
      ) : null}
      <dl className={s.kv}>
        <dt>نام</dt>
        <dd>{req.applicant}</dd>
        <dt>موبایل</dt>
        <dd>
          <bdi dir="ltr">{req.phone}</bdi>
        </dd>
        <dt>محدوده</dt>
        <dd>{req.area}</dd>
      </dl>
      <h3>مدارک</h3>
      {req.documents.length ? (
        <ul className={r.docs} aria-label="مدارک">
          {req.documents.map((doc) => (
            <li key={doc.key} className={r.doc}>
              <strong>{doc.label}</strong>
              {doc.type === 'TEXT' ? (
                <bdi dir="ltr">{doc.maskedValue ?? '—'}</bdi>
              ) : (
                <>
                  {doc.description ? <small>{doc.description}</small> : null}
                  <Button
                    variant="secondary"
                    aria-label={`مشاهده‌ی ${doc.label}`}
                    onClick={() => setViewing(doc)}
                  >
                    مشاهده
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className={s.note}>مدرکی ثبت نشده است.</p>
      )}
      {viewing ? <DocumentViewer requestId={req.id} doc={viewing} onClose={() => setViewing(null)} /> : null}
      {deciding ? (
        <DecisionDialog
          req={req}
          reject={deciding === 'reject'}
          onClose={() => setDeciding(null)}
          onDone={() => goUrl(listPath)}
        />
      ) : null}
    </section>
  );
}
