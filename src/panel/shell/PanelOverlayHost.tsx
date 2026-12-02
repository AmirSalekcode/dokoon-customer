import { ConfirmDialog } from '@/components/library/ConfirmDialog';
import { logout } from '../auth/flow';
import { usePanelNav } from '../nav/nav';
import { AlertOverlay, PrepOverlay, ReasonOverlay } from '../orders/OrderOverlays';
import { CustomConfirm, type ConfirmSpec } from './confirm';
import { confirmClose } from './openSwitch';

/** The panel's one overlay at a time. `onLogout`: the site ends its own cookie session instead (KAN-160). */
export function PanelOverlayHost({ onLogout = () => void logout() }: { onLogout?: () => void }) {
  const overlay = usePanelNav((st) => st.overlay);
  const closeOverlay = usePanelNav((st) => st.closeOverlay);
  if (overlay?.kind === 'alert') return <AlertOverlay />;
  if (overlay?.kind === 'prep' && typeof overlay.props?.id === 'string')
    return <PrepOverlay key={overlay.props.id} id={overlay.props.id} />;
  if (overlay?.kind === 'reason' && typeof overlay.props?.id === 'string')
    return <ReasonOverlay key={overlay.props.id} id={overlay.props.id} />;
  if (overlay?.kind !== 'confirm') return null;
  if (overlay.props?.action === 'custom' && overlay.props.spec)
    return <CustomConfirm spec={overlay.props.spec as ConfirmSpec} />;
  if (overlay.props?.action === 'logout')
    return (
      <ConfirmDialog
        title="از حساب خارج می‌شوید؟"
        text="تا ورود دوباره، روی این دستگاه سفارش جدید دریافت نمی‌کنید. دستگاه‌های دیگر وارد می‌مانند."
        confirmLabel="خروج"
        tone="danger"
        onConfirm={() => {
          closeOverlay();
          onLogout();
        }}
        onCancel={closeOverlay}
      />
    );
  return (
    <ConfirmDialog
      title="رستوران بسته شود؟"
      text="تا وقتی دوباره باز کنید، سفارش جدید دریافت نمی‌کنید. ساعت کاری هفتگی تغییر نمی‌کند."
      confirmLabel="بستن رستوران"
      tone="danger"
      onConfirm={() => void confirmClose()}
      onCancel={closeOverlay}
    />
  );
}
