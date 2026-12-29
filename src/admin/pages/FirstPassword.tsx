import { useState, type FormEvent } from 'react';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import type { components } from '../api/schema';
import { requestPhoneCode, setFirstPassword, verifyFirst, type Outcome } from '../auth/loginFlow';
import { adminApi } from '../auth/session';
import { mmss, useCountdown } from '../auth/useCountdown';
import { mobileSchema, newPasswordSchema, phoneCodeSchema } from '../validation/auth';
import s from './LoginPage.module.css';

type Me = components['schemas']['AdminMe'];
type Step = 'phone' | 'code' | 'password';
export type Attempt = <T>(call: () => Promise<Outcome<T>>, done: (data: T) => void) => Promise<void>;

const TEXT: Record<Step, [string, string]> = {
  phone: ['اگر هنوز رمز ندارید، شماره‌ی موبایلی را که سوپر ادمین ثبت کرده وارد کنید.', 'ارسال کد'],
  code: ['اگر این شماره برای ادمین ثبت شده باشد، کد ۴رقمی پیامک می‌شود.', 'تأیید کد'],
  password: ['رمز حداقل ۱۲ نویسه و شامل حرف و عدد باشد.', 'ثبت رمز و ورود'],
};

/**
 * «تعیین رمز ورود اول» (D-260): phone → 4-digit SMS code → new password, which also signs the admin in. The
 * server never says whether a phone is an admin's, so the texts do not either. The one-time setup token stays
 * in this component's state only.
 */
export function FirstPassword(props: {
  busy: boolean;
  err: string;
  setErr: (text: string) => void;
  attempt: Attempt;
  onSignedIn: (me: Me) => void;
  onBack: () => void;
}) {
  const { busy, err, setErr, attempt } = props;
  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [token, setToken] = useState('');
  const [form, setForm] = useState({ next: '', repeat: '' });
  const [resendAt, setResendAt] = useState(0);
  const resendLeft = useCountdown(resendAt);
  const edit = (set: (v: string) => void) => (v: string) => {
    set(v);
    setErr('');
  };

  const sendCode = () => {
    const r = mobileSchema.safeParse(phone);
    if (!r.success) return setErr(r.error.issues[0].message);
    void attempt(
      () => requestPhoneCode(adminApi(), r.data),
      (c) => {
        setResendAt(Date.now() + c.resendAfterSec * 1000);
        setPhone(r.data);
        setCode('');
        setStep('code');
      },
    );
  };

  function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (step === 'phone') return sendCode();
    if (step === 'code') {
      const r = phoneCodeSchema.safeParse(code);
      if (!r.success) return setErr('کد ۴رقمی را کامل وارد کنید.');
      return void attempt(
        () => verifyFirst(adminApi(), phone, r.data),
        (setupToken) => {
          setToken(setupToken);
          setStep('password');
        },
      );
    }
    const r = newPasswordSchema.safeParse(form);
    if (!r.success) return setErr(r.error.issues[0].message);
    void attempt(() => setFirstPassword(adminApi(), token, r.data.next), props.onSignedIn);
  }

  const [sub, cta] = TEXT[step];
  return (
    <form className={s.box} onSubmit={submit} noValidate>
      <h1 className={s.h2}>تعیین رمز ورود اول</h1>
      <p className={s.mu}>{sub}</p>
      {step === 'phone' ? (
        <TextField
          label="شماره‌ی موبایل"
          value={phone}
          onChange={edit(setPhone)}
          ltr
          numeric
          maxDigits={11}
          autoComplete="tel"
          autoFocus
        />
      ) : null}
      {step === 'code' ? (
        <TextField
          key="code"
          label="کد پیامک (۴ رقم)"
          value={code}
          onChange={edit(setCode)}
          numeric
          maxDigits={4}
          autoComplete="one-time-code"
          inputClassName={s.code}
          autoFocus
        />
      ) : null}
      {step === 'password' ? (
        <>
          <TextField
            label="رمز جدید"
            type="password"
            ltr
            value={form.next}
            onChange={edit((next) => setForm((f) => ({ ...f, next })))}
            autoComplete="new-password"
            autoFocus
          />
          <TextField
            label="تکرار رمز جدید"
            type="password"
            ltr
            value={form.repeat}
            onChange={edit((repeat) => setForm((f) => ({ ...f, repeat })))}
            autoComplete="new-password"
          />
        </>
      ) : null}
      {err ? (
        <p className={s.er} role="alert">
          {err}
        </p>
      ) : null}
      <Button type="submit" block size="lg" loading={busy} disabled={busy}>
        {cta}
      </Button>
      {step === 'code' ? (
        <Button variant="ghost" disabled={busy || resendLeft > 0} onClick={sendCode}>
          {resendLeft > 0 ? `ارسال دوباره‌ی کد تا ${mmss(resendLeft)}` : 'ارسال دوباره‌ی کد'}
        </Button>
      ) : null}
      <Button variant="ghost" onClick={props.onBack} disabled={busy}>
        بازگشت به ورود
      </Button>
    </form>
  );
}
