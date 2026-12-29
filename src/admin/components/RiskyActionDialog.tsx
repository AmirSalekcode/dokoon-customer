import { useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { toast } from '@/ui/toast';
import { signOut } from '../auth/session';
import { REASON_MAX, riskConfirmSchema, type RiskConfirm } from '../validation/risk';
import { AdminDialog } from './AdminDialog';
import d from './AdminDialog.module.css';
import s from './RiskyActionDialog.module.css';

/** One line of the «before → after» summary (values already formatted and masked by the caller/server). */
export interface RiskChange {
  label: string;
  before: string;
  after: string;
}

/** What a high-risk command call returns (an openapi-fetch result). */
export interface RiskResult {
  response: Response;
  data?: unknown;
  error?: unknown;
}
/** 409s that are a rule, not somebody else's change: their text stays in the form. */
const RULES = [
  'PAYOUT_ACCOUNT_UNAVAILABLE',
  'SECOND_APPROVER_REQUIRED',
  'ORDER_NOT_CANCELED',
  'NO_ELIGIBLE_ORDERS',
  'STATEMENT_ALREADY_FROZEN',
  'STATEMENT_EMPTY',
];

export interface RiskyActionDialogProps {
  title: string;
  /** What will happen, in one or two sentences. */
  text?: string;
  changes: readonly RiskChange[];
  confirmLabel: string;
  tone?: 'danger' | 'primary';
  /**
   * Sends the command with the confirm part in the body and `idempotencyKey` in the `Idempotency-Key` header.
   * The server checks the password, writes the audit entry and answers 409/412 on a concurrent change.
   */
  submit: (confirm: RiskConfirm, idempotencyKey: string) => Promise<RiskResult>;
  successMessage: string | ((data: unknown) => string);
  onDone: () => void;
  onClose: () => void;
  /** After «این مورد هم‌زمان تغییر کرد»: load the object again (the dialog closes). */
  onReload: () => void;
}

const CONFLICT = 'این مورد هم‌زمان تغییر کرد';
type Problem = { code?: string; message?: string };

/**
 * One confirm flow for every high-risk admin action (KAN-213): a before/after summary, a required reason, the
 * password again, and one `Idempotency-Key` for the life of the dialog — so a double click or a retry after a
 * lost answer is the same command to the server, which runs it once.
 */
export function RiskyActionDialog(props: RiskyActionDialogProps) {
  const { title, text, changes, confirmLabel, tone = 'danger', submit, onClose } = props;
  const [key] = useState(() => crypto.randomUUID());
  const [form, setForm] = useState({ reason: '', password: '' });
  const [fieldErr, setFieldErr] = useState<{ reason?: string; password?: string }>({});
  const [err, setErr] = useState('');
  const [conflict, setConflict] = useState(false);
  const [conflictText, setConflictText] = useState('');
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);

  const set = (k: keyof typeof form) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setFieldErr((e) => ({ ...e, [k]: undefined }));
    setErr('');
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (sending.current || conflict) return;
    const r = riskConfirmSchema.safeParse(form);
    if (!r.success) {
      const next: typeof fieldErr = {};
      for (const issue of r.error.issues) {
        const k = issue.path[0] as 'reason' | 'password';
        next[k] ??= issue.message;
      }
      return setFieldErr(next);
    }
    sending.current = true;
    setBusy(true);
    try {
      const { response, data, error } = await submit(r.data, key);
      const p = (error ?? {}) as Problem;
      if (response.ok) {
        const done = props.successMessage;
        toast(typeof done === 'string' ? done : done(data), 'success');
        return props.onDone();
      }
      if (p.code && RULES.includes(p.code)) return setErr(p.message ?? '');
      if (response.status === 409 || response.status === 412) {
        setConflictText(p.message ?? '');
        return setConflict(true);
      }
      if (response.status === 423) {
        signOut();
        return toast('حساب برای ۱۵ دقیقه قفل شد.', 'error');
      }
      if (p.code === 'CONFIRM_PASSWORD_INVALID') {
        setForm((f) => ({ ...f, password: '' }));
        return setFieldErr({ password: 'رمز عبور نادرست است.' });
      }
      setErr(p.message ?? 'انجام نشد؛ دوباره تلاش کنید.');
    } catch {
      setErr('اتصال برقرار نشد؛ دوباره تلاش کنید.');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <AdminDialog title={title} onClose={busy ? undefined : onClose}>
      <form className={d.form} onSubmit={onSubmit} noValidate>
        {text ? <p className={d.text}>{text}</p> : null}
        {changes.length ? (
          <dl className={s.changes} aria-label="تغییرات">
            {changes.map((c) => (
              <div key={c.label} className={s.change}>
                <dt>{c.label}</dt>
                <dd>
                  <span className={s.before}>{c.before}</span>
                  <span aria-hidden="true">←</span>
                  <span className={s.sr}>به</span>
                  <b>{c.after}</b>
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
        {conflict ? (
          <div className={s.conflict} role="alert">
            <b>{CONFLICT}</b>
            {conflictText ? <span>{conflictText}</span> : null}
            <span>
              کس دیگری همین حالا آن را عوض کرد. دوباره بارگذاری کنید و اگر لازم بود، از نو اقدام کنید.
            </span>
          </div>
        ) : (
          <>
            <TextField
              label="دلیل (در گزارش فعالیت ثبت می‌شود)"
              rows={3}
              value={form.reason}
              onChange={set('reason')}
              error={fieldErr.reason}
              maxLength={REASON_MAX}
            />
            <TextField
              label="برای تأیید، رمز عبور خود را دوباره وارد کنید"
              type="password"
              ltr
              value={form.password}
              onChange={set('password')}
              error={fieldErr.password}
              autoComplete="current-password"
            />
          </>
        )}
        {err ? (
          <p className={d.er} role="alert">
            {err}
          </p>
        ) : null}
        <div className={d.actions}>
          {conflict ? (
            <Button
              onClick={() => {
                props.onReload();
                onClose();
              }}
            >
              بارگذاری دوباره
            </Button>
          ) : (
            <>
              <Button variant="secondary" onClick={onClose} disabled={busy}>
                انصراف
              </Button>
              <Button type="submit" variant={tone} loading={busy} disabled={busy}>
                {confirmLabel}
              </Button>
            </>
          )}
        </div>
      </form>
    </AdminDialog>
  );
}
