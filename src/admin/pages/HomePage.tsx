import { useState } from 'react';
import { Button } from '@/components/base/Button';
import { logout, useAdminSession } from '../auth/session';
import { CityPicker } from '../components/CityPicker';
import { ChangePasswordDialog } from './ChangePasswordDialog';
import s from './HomePage.module.css';

/** Signed-in landing until the panel shell and dashboard arrive (KAN-211): who is signed in + account actions. */
export default function HomePage() {
  const me = useAdminSession((st) => st.me);
  const [changing, setChanging] = useState(false);
  if (!me) return null;
  return (
    <main className={s.page}>
      <h1 className={s.h1}>پنل مدیریت دکون</h1>
      <p className={s.mu}>
        {me.name} · {me.role === 'super' ? 'سوپر ادمین' : `ادمین شهر · ${me.city?.name ?? ''}`}
      </p>
      {me.role === 'super' ? <CityPicker /> : null}
      <div className={s.actions}>
        <Button variant="secondary" onClick={() => setChanging(true)}>
          تغییر رمز عبور
        </Button>
        <Button variant="danger" onClick={() => void logout()}>
          خروج از حساب
        </Button>
      </div>
      {changing ? <ChangePasswordDialog onClose={() => setChanging(false)} /> : null}
    </main>
  );
}
