import { useState, type FormEvent } from 'react';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { toast } from '@/ui/toast';
import { AdminDialog } from '../components/AdminDialog';
import d from '../components/AdminDialog.module.css';
import { changePassword, requestPhoneCode } from '../auth/loginFlow';
import { adminApi, signOut } from '../auth/session';
import { changePasswordSchema, mobileSchema } from '../validation/auth';

/**
 * «تغییر رمز عبور» (account menu, ROADMAP-ADMIN §3.6, D-260): a fresh SMS code, then the passwords. The server
 * ends every other session of this admin.
 */
export function ChangePasswordDialog({ onClose }: { onClose: () => void }) {
  const [phone, setPhone] = useState('');
  const [sent, setSent] = useState(false);
  const [form, setForm] = useState({ code: '', current: '', next: '', repeat: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErr('');
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!sent) {
      const p = mobileSchema.safeParse(phone);
      if (!p.success) return setErr(p.error.issues[0].message);
      setBusy(true);
      try {
        const r = await requestPhoneCode(adminApi(), p.data);
        if (r.ok) setSent(true);
        else if (r.kind !== 'locked') setErr(r.message);
      } catch {
        setErr('خطایی پیش آمد؛ دوباره تلاش کنید.');
      } finally {
        setBusy(false);
      }
      return;
    }
    const r = changePasswordSchema.safeParse(form);
    if (!r.success) return setErr(r.error.issues[0].message);
    setBusy(true);
    try {
      const { code, current, next } = r.data;
      const done = await changePassword(adminApi(), { code, currentPassword: current, newPassword: next });
      if (done.ok) {
        toast('رمز عبور تغییر کرد.', 'success');
        return onClose();
      }
      if (done.kind === 'locked') {
        signOut();
        return toast('ورود برای ۱۵ دقیقه قفل شد.', 'error');
      }
      setErr(done.message);
    } catch {
      setErr('خطایی پیش آمد؛ دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminDialog title="تغییر رمز عبور" onClose={busy ? undefined : onClose}>
      <form className={d.form} onSubmit={submit} noValidate>
        <p className={d.text}>
          {sent
            ? 'حداقل ۱۲ نویسه و شامل حرف و عدد. بعد از تغییر، از دستگاه‌های دیگر خارج می‌شوید.'
            : 'شماره‌ی موبایل خودتان را وارد کنید تا کد تأیید پیامک شود.'}
        </p>
        {!sent ? (
          <TextField
            label="شماره‌ی موبایل شما"
            ltr
            numeric
            maxDigits={11}
            value={phone}
            onChange={(v) => {
              setPhone(v);
              setErr('');
            }}
            autoComplete="tel"
          />
        ) : (
          <>
            <TextField
              key="code"
              label="کد پیامک (۴ رقم)"
              numeric
              maxDigits={4}
              value={form.code}
              onChange={set('code')}
              autoComplete="one-time-code"
            />
            <TextField
              label="رمز فعلی"
              type="password"
              ltr
              value={form.current}
              onChange={set('current')}
              autoComplete="current-password"
            />
            <TextField
              label="رمز جدید"
              type="password"
              ltr
              value={form.next}
              onChange={set('next')}
              autoComplete="new-password"
            />
            <TextField
              label="تکرار رمز جدید"
              type="password"
              ltr
              value={form.repeat}
              onChange={set('repeat')}
              autoComplete="new-password"
            />
          </>
        )}
        {err ? (
          <p className={d.er} role="alert">
            {err}
          </p>
        ) : null}
        <div className={d.actions}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            انصراف
          </Button>
          <Button type="submit" loading={busy}>
            {sent ? 'تغییر رمز' : 'ارسال کد'}
          </Button>
        </div>
      </form>
    </AdminDialog>
  );
}
