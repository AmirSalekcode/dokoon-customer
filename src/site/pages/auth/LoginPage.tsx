import { useState, type FormEvent } from 'react';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { Icon } from '@/components/primitives/Icon';
import { Logo } from '@/components/primitives/Logo';
import type { LoginRole } from '../../auth/afterLogin';
import { useLoginFlow } from '../../auth/loginFlow';
import { requestCode } from '../../auth/session';
import { useSiteDemo } from '../../config/useSiteDemo';
import { go, useRouter } from '../../router/router';
import { matchUrl, safeAfter } from '../../router/routes';
import { SiteLink } from '../../router/SiteLink';
import { loginSchema } from '../../validation/login';
import { StaticPage } from '../static/StaticPage';
import s from './auth.module.css';

const COPY: Record<LoginRole, { tab: string; title: string; text: string }> = {
  customer: {
    tab: 'مشتری هستم',
    title: 'ورود یا ثبت‌نام',
    text: 'شماره‌ی موبایل خود را وارد کنید تا کد تأیید برایتان پیامک شود.',
  },
  owner: {
    tab: 'رستوران‌دار هستم',
    title: 'ورود رستوران‌دار',
    text: 'با شماره‌ی ثبت‌شده برای رستوران وارد شوید تا سفارش‌ها را ببینید و مدیریت کنید.',
  },
};

const FAILED = 'ارسال کد ممکن نشد. دوباره تلاش کنید.';
const OFFLINE = 'ارسال کد ممکن نشد. اتصال را بررسی کنید.';
const TOO_MANY = 'تعداد تلاش‌ها زیاد است. کمی بعد دوباره تلاش کنید.';

function RoleSwitch({ role }: { role: LoginRole }) {
  return (
    <fieldset className={s.roles}>
      <legend className="visually-hidden">نوع ورود</legend>
      {(Object.keys(COPY) as LoginRole[]).map((key) => (
        <label key={key} className={s.role}>
          <input
            type="radio"
            name="role"
            checked={role === key}
            onChange={() => useLoginFlow.setState({ role: key })}
          />
          <span>{COPY[key].tab}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** The design sample owner account: dev and mock builds only (the data is not in production). */
function DemoOwner() {
  const demo = useSiteDemo();
  if (!demo) return null;
  const { demoBox, ownerAccount } = demo;
  return (
    <aside className={s.demo} aria-label={demoBox.label}>
      <b>{demoBox.title}</b>
      <span>شماره: {demoBox.phone}</span>
      <span>کد تأیید: {demoBox.otp}</span>
      <button
        type="button"
        className={s.link}
        onClick={() => useLoginFlow.setState({ phone: ownerAccount.phone })}
      >
        پر کردن شماره
      </button>
      <small>{demoBox.note}</small>
    </aside>
  );
}

/** Phone entry (screen-specs `login`, D-150): the same rules as the apps, in the website layout. */
export default function LoginPage() {
  const rawAfter = useRouter((st) => st.match?.query.after);
  const after = safeAfter(rawAfter);
  const picked = useLoginFlow((st) => st.role);
  const role: LoginRole =
    picked ?? (after && matchUrl(after)?.name.startsWith('panel') ? 'owner' : 'customer');
  const phone = useLoginFlow((st) => st.phone);
  const terms = useLoginFlow((st) => st.terms);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  const parsed = loginSchema.safeParse({ phone, terms });
  const phoneError =
    phone.length >= 11 && !loginSchema.shape.phone.safeParse(phone).success
      ? 'شماره‌ی موبایل معتبر نیست (مثل ۰۹۱۲۳۴۵۶۷۸۹).'
      : undefined;

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!parsed.success || busy) return;
    setBusy(true);
    setFailed('');
    try {
      // Server messages are not shown: only what the status says.
      const { status, data } = await requestCode(role, parsed.data.phone);
      if (!data) return setFailed(status === 429 ? TOO_MANY : FAILED);
      useLoginFlow.setState({
        pending: {
          role,
          phone: parsed.data.phone,
          after,
          codeLength: data.codeLength ?? 4,
          resendAt: Date.now() + (data.resendAfterSec ?? 120) * 1000,
        },
      });
      go('otp');
    } catch {
      setFailed(OFFLINE);
    } finally {
      setBusy(false);
    }
  };

  return (
    <StaticPage title={COPY[role].title}>
      {/* The design's logo above the role switch (KAN-189). */}
      <Logo height={32} className={s.logo} />
      <RoleSwitch role={role} />
      <p className={s.text}>{COPY[role].text}</p>
      {role === 'owner' ? <DemoOwner /> : null}
      <form className={s.form} noValidate onSubmit={(e) => void send(e)}>
        <TextField
          label="شماره‌ی موبایل"
          value={phone}
          onChange={(v) => {
            useLoginFlow.setState({ phone: v });
            setFailed('');
          }}
          numeric
          maxDigits={11}
          size="lg"
          type="tel"
          autoComplete="tel"
          placeholder="۰۹۱۲۳۴۵۶۷۸۹"
          error={phoneError}
        />
        <div className={s.terms}>
          <label className={s.check}>
            <input
              type="checkbox"
              checked={terms}
              aria-label="پذیرش قوانین و مقررات دکون"
              onChange={(e) => useLoginFlow.setState({ terms: e.target.checked })}
            />
            <span aria-hidden="true">
              <Icon name="check" size={16} />
            </span>
          </label>
          <p>
            با ورود،{' '}
            <SiteLink to="terms" className={s.link}>
              قوانین و مقررات
            </SiteLink>{' '}
            دکون را می‌پذیرم.
          </p>
        </div>
        {failed ? (
          <p className={s.error} role="alert">
            {failed}
          </p>
        ) : null}
        <Button type="submit" size="lg" block loading={busy} disabled={!parsed.success}>
          دریافت کد تأیید
        </Button>
      </form>
    </StaticPage>
  );
}
