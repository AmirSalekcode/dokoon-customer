import type { ReactNode } from 'react';
import { useDialogFocus } from '@/components/base/useDialogFocus';
import s from './AdminDialog.module.css';

/** Modal dialog of the admin panel (one at a time): focus trap, Escape closes when `onClose` is given. */
export function AdminDialog({
  title,
  children,
  onClose,
  role = 'dialog',
}: {
  title: string;
  children: ReactNode;
  onClose?: () => void;
  role?: 'dialog' | 'alertdialog';
}) {
  const ref = useDialogFocus<HTMLDivElement>(onClose);
  return (
    <>
      <div className={s.scrim} onClick={onClose} />
      <div ref={ref} className={s.dlg} role={role} aria-modal="true" aria-label={title} tabIndex={-1}>
        <h2 className={s.title}>{title}</h2>
        {children}
      </div>
    </>
  );
}
