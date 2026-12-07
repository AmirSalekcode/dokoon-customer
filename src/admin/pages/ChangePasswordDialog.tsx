import { useState, type FormEvent } from 'react';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { toast } from '@/ui/toast';
import { AdminDialog } from '../components/AdminDialog';
import d from '../components/AdminDialog.module.css';
import { adminApi, signOut } from '../auth/session';
import { changePasswordSchema } from '../validation/auth';

/** «تغییر رمز عبور» (account menu, ROADMAP-ADMIN §3.6): the server ends every other session of this admin. */
export function ChangePasswordDialog({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({ current: '', next: '', repeat: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErr('');
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const r = changePasswordSchema.safeParse(form);
    if (!r.success) return setErr(r.error.issues[0].message);
    setBusy(true);
    try {
      const { error, response } = await adminApi().POST('/admin/auth/password', {
        body: { current: r.data.current, next: r.data.next },
      });
      if (response.ok) {
        toast('رمز عبور تغییر کرد.', 'success');
        return onClose();
      }
      if (response.status === 423) {
        signOut();
        return toast('ورود برای ۱۵ دقیقه قفل شد.', 'error');
      }
      setErr(error?.code === 'PASSWORD_CURRENT_INVALID' ? 'رمز فعلی نادرست است.' : (error?.message ?? ''));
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
          حداقل ۱۲ نویسه و شامل حرف و عدد. بعد از تغییر، از دستگاه‌های دیگر خارج می‌شوید.
        </p>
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
            تغییر رمز
          </Button>
        </div>
      </form>
    </AdminDialog>
  );
}
