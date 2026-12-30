import { useToast, type ToastItem } from '@/ui/toast';
import { ICONS, Icon } from '@/components/primitives/Icon';
import s from './base.module.css';

const MARK = { info: ICONS.info, success: ICONS.check, error: ICONS.close, warn: ICONS.info };

/** Presentational toast. */
export function Toast({ text, tone = 'info' }: Pick<ToastItem, 'text' | 'tone'>) {
  return (
    <div className={[s.toast, s[`toast_${tone}`]].join(' ')} role={tone === 'error' ? 'alert' : undefined}>
      <span className={s.toastMark}>
        <Icon d={MARK[tone]} size={16} />
      </span>
      {text}
    </div>
  );
}

/**
 * Mount once inside the app frame. aria-live announces messages to screen readers.
 * `placement="page"` (public site): fixed to the window, with no room kept for a bottom nav.
 */
export function ToastHost({ placement }: { placement?: 'page' } = {}) {
  const toasts = useToast((st) => st.toasts);
  return (
    <div className={s.toastHost} data-placement={placement} aria-live="polite" role="status">
      {toasts.map((t) => (
        <Toast key={t.id} text={t.text} tone={t.tone} />
      ))}
    </div>
  );
}
