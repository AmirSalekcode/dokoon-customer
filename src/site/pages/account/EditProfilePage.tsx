import { useState } from 'react';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { formatPhone } from '@/lib/format';
import { toast } from '@/ui/toast';
import { siteApi, updateUser, useSiteSession } from '../../auth/session';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { back } from '../../router/router';
import { fieldErrorsOf, validateEditProfile } from '../../validation/editProfile';
import { serverMessage } from '../orders/CancelPage';
import s from './account.module.css';

/**
 * `/account/edit` (KAN-158, screen-specs §6 editprof): the name; the mobile number is shown only (changing
 * it needs an OTP flow the contract does not offer). A 422 from the server is shown beside the field.
 */
export default function EditProfilePage() {
  const user = useSiteSession((st) => st.user);
  const [name, setName] = useState(user?.name ?? '');
  const [busy, setBusy] = useState(false);
  const [fieldError, setFieldError] = useState('');
  const [error, setError] = useState('');
  const checked = validateEditProfile({ name });
  const changed = checked.ok && checked.body.name !== (user?.name ?? '');

  const save = async () => {
    if (!checked.ok || busy) return;
    setBusy(true);
    setError('');
    setFieldError('');
    try {
      const { data, error: err } = await siteApi().PATCH('/me', { body: checked.body });
      if (err !== undefined) {
        const fields = fieldErrorsOf(err);
        if (fields.name) setFieldError(fields.name);
        else setError(serverMessage(err, 'ذخیره انجام نشد.'));
        return;
      }
      const cur = useSiteSession.getState().user;
      updateUser({ ...cur, ...data, name: data?.name ?? checked.body.name });
      toast('پروفایل ذخیره شد', 'success');
      back();
    } catch {
      setError('اتصال برقرار نشد. دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  };

  const shownError = fieldError || (name && !checked.ok ? checked.errors.name : undefined);
  return (
    <PageContainer className={`${s.page} ${s.narrow}`}>
      <h1 className={s.title}>ویرایش پروفایل</h1>
      <TextField
        label="نام و نام خانوادگی"
        value={name}
        onChange={(v) => {
          setName(v);
          setFieldError('');
        }}
        autoComplete="name"
        maxLength={60}
        error={shownError}
      />
      <TextField
        label="شماره‌ی موبایل"
        value={user?.phone ? formatPhone(user.phone) : ''}
        onChange={() => {}}
        readOnly
        hint="برای تغییر شماره با پشتیبانی تماس بگیرید."
      />
      {error ? (
        <p className={s.alert} role="alert">
          {error}
        </p>
      ) : null}
      <Button size="lg" block disabled={!changed || busy} onClick={() => void save()}>
        ذخیره
      </Button>
    </PageContainer>
  );
}
