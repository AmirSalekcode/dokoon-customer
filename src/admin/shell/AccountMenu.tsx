import { useEffect, useId, useRef, useState } from 'react';
import { logout, useAdminSession, type AdminMe } from '../auth/session';
import s from './AdminShell.module.css';

export const roleLabel = (me: AdminMe) => (me.role === 'super' ? 'سوپر ادمین' : 'ادمین شهر');

/** Header account menu (prototype): who is signed in, change password, sign out. Escape or outside closes. */
export function AccountMenu({ me, onChangePassword }: { me: AdminMe; onChangePassword: () => void }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    wrap.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const pick = (action: () => void) => () => {
    setOpen(false);
    action();
  };

  return (
    <div className={s.dw} ref={wrap}>
      <button
        ref={button}
        type="button"
        className={`${s.tb} ${s.av}`}
        aria-label={`حساب کاربری ${me.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <i aria-hidden="true">{me.name.trim().charAt(0)}</i>
        <span className={s.hm}>{me.name}</span>
      </button>
      {open ? (
        <div className={s.dd} id={menuId} role="menu" aria-label="حساب کاربری">
          <div className={s.dh}>
            <b>{me.name}</b>
            <small>{`${roleLabel(me)} · ${me.email}`}</small>
          </div>
          <button type="button" role="menuitem" className={s.ri} onClick={pick(onChangePassword)}>
            تغییر رمز عبور
          </button>
          {import.meta.env.MODE === 'mock' ? (
            <button
              type="button"
              role="menuitem"
              className={s.ri}
              onClick={pick(() => useAdminSession.setState({ status: 'expired', me: null }))}
            >
              نمایش انقضای نشست (نمونه)
            </button>
          ) : null}
          <button
            type="button"
            role="menuitem"
            className={`${s.ri} ${s.dn}`}
            onClick={pick(() => void logout())}
          >
            خروج از حساب
          </button>
        </div>
      ) : null}
    </div>
  );
}
