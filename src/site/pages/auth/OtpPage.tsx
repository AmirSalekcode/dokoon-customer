import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { formatMmss, formatPhone, toFaDigits } from '@/lib/format';
import { toast } from '@/ui/toast';
import { afterLogin, type LoginResult } from '../../auth/afterLogin';
import { useLoginFlow, type PendingCode } from '../../auth/loginFlow';
import { requestCode, signIn, signInOwner } from '../../auth/session';
import { back, replace, replaceBack } from '../../router/router';
import { parseCode } from '../../validation/login';
import { StaticPage } from '../static/StaticPage';
import s from './auth.module.css';

const WRONG = 'کد واردشده درست نیست.';
const FAILED = 'تأیید کد ممکن نشد. دوباره تلاش کنید.';
const OFFLINE = 'تأیید کد ممکن نشد. اتصال را بررسی کنید.';
const TOO_MANY = 'تعداد تلاش‌ها زیاد است. کمی بعد دوباره تلاش کنید.';
const failure = (status: number) => (status === 400 ? WRONG : status === 429 ? TOO_MANY : FAILED);

/** Checks the code with the sign-in of the picked role. */
async function verify(
  pending: PendingCode,
  code: string,
): Promise<{ result: LoginResult } | { error: string }> {
  if (pending.role === 'owner') {
    const res = await signInOwner(pending.phone, code);
    return res.ok ? { result: { role: 'owner', status: res.restaurant } } : { error: failure(res.status) };
  }
  const res = await signIn(pending.phone, code);
  if (res.error || res.status !== 200) return { error: failure(res.status) };
  return {
    result: {
      role: 'customer',
      isNewUser: !!res.isNewUser,
      hasName: !!res.user?.name?.trim(),
      // Not in the contract yet (note 46): absent means the server did not say.
      hasRestaurant: (res.user as { hasRestaurant?: boolean } | undefined)?.hasRestaurant === true,
    },
  };
}

function CodeForm({ pending }: { pending: PendingCode }) {
  const [code, setCode] = useState('');
  const [resendAt, setResendAt] = useState(pending.resendAt);
  const [now, setNow] = useState(() => Date.now());
  const left = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  /** A new key remounts the field, which restarts the shake and gives it the focus back. */
  const [attempt, setAttempt] = useState(0);
  const len = pending.codeLength;
  const complete = parseCode(code, len) !== null;

  useEffect(() => {
    if (left <= 0) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [left > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (value: string) => {
    const parsed = parseCode(value, len);
    if (!parsed || busy) return;
    setBusy(true);
    setError('');
    try {
      const answer = await verify(pending, parsed);
      if ('error' in answer) {
        setError(answer.error);
        setCode('');
        setAttempt((n) => n + 1);
        return;
      }
      useLoginFlow.setState({ pending: null, phone: '', terms: false, role: null });
      replaceBack(afterLogin(answer.result, pending.after));
    } catch {
      setError(OFFLINE);
    } finally {
      setBusy(false);
    }
  };

  const onChange = (value: string) => {
    setCode(value);
    setError('');
    if (value.length === len) void submit(value); // SMS autofill or the last digit
  };

  const resend = async () => {
    try {
      const { status, data } = await requestCode(pending.role, pending.phone);
      if (!data) return toast(status === 429 ? TOO_MANY : 'ارسال دوباره ممکن نشد.', 'error');
      const sentAt = Date.now();
      setNow(sentAt);
      setResendAt(sentAt + (data.resendAfterSec ?? 120) * 1000);
      toast('کد دوباره ارسال شد');
    } catch {
      toast('ارسال دوباره ممکن نشد.', 'error');
    }
  };

  const changeRole = () => {
    useLoginFlow.setState({ role: pending.role === 'owner' ? 'customer' : 'owner' });
    back();
  };

  return (
    <>
      <p className={s.text}>
        کد {toFaDigits(len)} رقمی ارسال‌شده به <bdi dir="ltr">{formatPhone(pending.phone)}</bdi> را وارد کنید.
      </p>
      <p className={s.text}>
        ورود به‌عنوان <b>{pending.role === 'owner' ? 'رستوران‌دار' : 'مشتری'}</b> ·{' '}
        <button type="button" className={s.link} onClick={changeRole}>
          تغییر نقش
        </button>
      </p>
      <form
        className={s.form}
        noValidate
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void submit(code);
        }}
      >
        <TextField
          key={attempt}
          className={attempt ? s.shake : undefined}
          label="کد تأیید"
          value={code}
          onChange={onChange}
          numeric
          maxDigits={len}
          size="lg"
          autoComplete="one-time-code"
          autoFocus
          error={error || undefined}
          inputClassName={s.code}
        />
        <button type="button" className={s.link} onClick={back}>
          ویرایش شماره
        </button>
        <p className={s.text} aria-live="polite">
          {left > 0 ? `ارسال مجدد کد تا ${formatMmss(left)} دیگر` : 'کد را دریافت نکردید؟'}
        </p>
        <Button variant="ghost" disabled={left > 0} onClick={() => void resend()}>
          ارسال مجدد کد
        </Button>
        <Button type="submit" size="lg" block loading={busy} disabled={!complete}>
          تأیید و ورود
        </Button>
      </form>
    </>
  );
}

/** Code entry (screen-specs `otp`): countdown, resend, wrong-code feedback, auto-submit. */
export default function OtpPage() {
  // Read once: it is cleared on success, while this page is still on screen.
  const [pending] = useState(() => useLoginFlow.getState().pending);

  useEffect(() => {
    if (!pending) replace('login');
  }, [pending]);

  if (!pending) return null;
  return (
    <StaticPage title="کد تأیید">
      <CodeForm pending={pending} />
    </StaticPage>
  );
}
