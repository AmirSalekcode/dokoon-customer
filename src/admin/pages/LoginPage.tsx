import { useState, type FormEvent } from 'react';
import { ApiError } from '@/api/errors';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { Logo } from '@/components/primitives/Logo';
import type { components } from '../api/schema';
import { login, resendCode, verifyCode, type Outcome } from '../auth/loginFlow';
import { adminApi, signIn } from '../auth/session';
import { mmss, useCountdown } from '../auth/useCountdown';
import { goUrl, safeAfter, useAdminRouter } from '../router/router';
import { codeSchema, identifierSchema } from '../validation/auth';
import { FirstPassword } from './FirstPassword';
import s from './LoginPage.module.css';
import { BRAND } from '@/brand';

/** Three-step sign-in (D-195, prototype «ورود به پنل مدیریت»): identifier → password → SMS code. */
type Step = 'id' | 'pw' | 'otp';
type Challenge = components['schemas']['OtpChallenge'];

const TITLE: Record<Step, [string, string, string]> = {
  id: ['ورود به پنل مدیریت', 'موبایل یا ایمیل ادمین خود را وارد کنید.', 'ادامه'],
  pw: ['رمز عبور', 'رمز عبور خود را وارد کنید.', 'تأیید رمز'],
  otp: ['کد پیامک', 'کد ۶رقمی برای موبایل شما پیامک شد.', 'ورود'],
};

export default function LoginPage() {
  const after = useAdminRouter((st) => st.query.get('after'));
  const [step, setStep] = useState<Step>('id');
  const [first, setFirst] = useState(false);
  const [idv, setIdv] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [pw, setPw] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [lockedUntil, setLockedUntil] = useState(0);
  const resendLeft = useCountdown(resendAt);
  const lockLeft = useCountdown(lockedUntil);

  /** Runs one sign-in call; the outcome's errors land on the screen. */
  async function attempt<T>(call: () => Promise<Outcome<T>>, done: (data: T) => void) {
    setBusy(true);
    setErr('');
    try {
      const r = await call();
      if (r.ok) done(r.data);
      else if (r.kind === 'locked') setLockedUntil(Date.now() + r.retryAfterSec * 1000);
      else setErr(r.message);
    } catch (e) {
      setErr(
        e instanceof ApiError && e.kind === 'offline'
          ? 'اینترنت متصل نیست؛ اتصال را بررسی کنید.'
          : 'خطایی پیش آمد؛ دوباره تلاش کنید.',
      );
    } finally {
      setBusy(false);
    }
  }

  const enter = (me: components['schemas']['AdminMe']) => {
    signIn(me);
    goUrl(safeAfter(after), 'replace');
  };
  const gotChallenge = (c: Challenge) => {
    setChallenge(c);
    setResendAt(Date.now() + c.resendAfterSec * 1000);
  };

  function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (step === 'id') {
      const r = identifierSchema.safeParse(idv);
      if (!r.success) return setErr(r.error.issues[0].message);
      setIdentifier(r.data);
      setErr('');
      return setStep('pw');
    }
    if (step === 'pw')
      return void attempt(
        () => login(adminApi(), identifier, pw),
        (c) => {
          gotChallenge(c);
          setPw('');
          setCode('');
          setStep('otp');
        },
      );
    const r = codeSchema.safeParse(code);
    if (!r.success || !challenge) return;
    void attempt(() => verifyCode(adminApi(), challenge.challengeId, r.data), enter);
  }

  const backStep = () => {
    setErr('');
    setCode('');
    setPw('');
    setStep(step === 'otp' ? 'pw' : 'id');
  };
  const restart = () => {
    setLockedUntil(0);
    setStep('id');
    setPw('');
    setCode('');
    setErr('');
  };

  const locked = lockedUntil > 0;
  const [title, sub, cta] = TITLE[step];
  const off =
    busy || (step === 'id' ? idv.trim().length < 3 : step === 'pw' ? pw.length < 8 : code.length < 6);

  return (
    <div className={s.page}>
      <aside className={s.brand}>
        <div className={s.brandIn}>
          <Logo className={s.logo} height={56} />
          <span className={s.tag}>پنل مدیریت</span>
          <p className={s.h1}>مدیریت {BRAND.name}، امن و سریع</p>
          <p className={s.lead}>
            سفارش‌ها، پرداخت‌ها، رستوران‌ها و پیک‌های همه‌ی شهرها در یک‌جا. ورود با رمز عبور و کد پیامک. بدون
            برنامه‌ی احراز هویت.
          </p>
        </div>
      </aside>
      <main className={s.side}>
        {locked ? (
          <section className={s.box} aria-live="polite">
            <h1 className={s.h2}>ورود قفل شد</h1>
            <p className={s.mu}>پس از ۵ رمز یا کد اشتباه، ورود برای ۱۵ دقیقه قفل می‌شود.</p>
            {lockLeft > 0 ? (
              <p className={s.lock} role="timer">
                زمان باقی‌مانده: <b>{mmss(lockLeft)}</b>
              </p>
            ) : (
              <Button block size="lg" onClick={restart}>
                ورود دوباره
              </Button>
            )}
          </section>
        ) : first ? (
          <FirstPassword
            busy={busy}
            err={err}
            setErr={setErr}
            attempt={attempt}
            onSignedIn={enter}
            onBack={() => {
              setErr('');
              setFirst(false);
            }}
          />
        ) : (
          <form className={s.box} onSubmit={submit} noValidate>
            <h1 className={s.h2}>{title}</h1>
            <p className={s.mu}>{sub}</p>
            {step === 'id' ? (
              <TextField
                label="موبایل یا ایمیل"
                value={idv}
                onChange={(v) => {
                  setIdv(v);
                  setErr('');
                }}
                ltr
                autoComplete="username"
                placeholder={`۰۹۱۲۳۴۵۶۷۸۹ یا name@${BRAND.domain}`}
                autoFocus
              />
            ) : null}
            {step === 'pw' ? (
              <TextField
                label="رمز عبور"
                type="password"
                value={pw}
                onChange={(v) => {
                  setPw(v);
                  setErr('');
                }}
                ltr
                autoComplete="current-password"
                autoFocus
              />
            ) : null}
            {step === 'otp' ? (
              <TextField
                label="کد پیامک (۶ رقم)"
                value={code}
                onChange={(v) => {
                  setCode(v);
                  setErr('');
                }}
                numeric
                maxDigits={6}
                inputMode="numeric"
                autoComplete="one-time-code"
                inputClassName={s.code}
                autoFocus
              />
            ) : null}
            {err ? (
              <p className={s.er} role="alert">
                {err}
              </p>
            ) : null}
            <Button type="submit" block size="lg" disabled={off} loading={busy}>
              {cta}
            </Button>
            {step === 'otp' && challenge ? (
              <Button
                variant="ghost"
                disabled={busy || resendLeft > 0}
                onClick={() =>
                  void attempt(() => resendCode(adminApi(), challenge.challengeId), gotChallenge)
                }
              >
                {resendLeft > 0 ? `ارسال دوباره‌ی کد تا ${mmss(resendLeft)}` : 'ارسال دوباره‌ی کد'}
              </Button>
            ) : null}
            {step !== 'id' ? (
              <Button variant="ghost" onClick={backStep}>
                بازگشت
              </Button>
            ) : (
              <Button
                variant="ghost"
                onClick={() => {
                  setErr('');
                  setFirst(true);
                }}
              >
                تعیین رمز ورود اول
              </Button>
            )}
            <ul className={s.notes}>
              <li>نشست پس از ۱۵ دقیقه بی‌فعالیتی بسته می‌شود.</li>
              <li>رمز حداقل ۱۲ نویسه، شامل حرف و عدد؛ هر ۹۰ روز باید عوض شود.</li>
              <li>پس از ۵ رمز یا کد اشتباه، ورود برای ۱۵ دقیقه قفل می‌شود.</li>
              <li>ورود از دستگاه جدید به شما اطلاع داده می‌شود.</li>
            </ul>
          </form>
        )}
      </main>
    </div>
  );
}
