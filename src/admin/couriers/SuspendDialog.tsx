import { adminApi } from '../auth/session';
import { RiskyActionDialog } from '../components/RiskyActionDialog';

/** Suspend / reactivate one courier: the shared risky-action flow (reason + password, audited). */
export function CourierSuspendDialog(props: {
  courier: { id: string; name: string; status: 'ACTIVE' | 'SUSPENDED' };
  onDone: () => void;
  onClose: () => void;
}) {
  const { courier: c, onDone, onClose } = props;
  const suspend = c.status === 'ACTIVE';
  return (
    <RiskyActionDialog
      title={`${suspend ? 'تعلیق' : 'فعال‌سازی'} ${c.name}`}
      text={
        suspend
          ? 'تا رفع تعلیق، پیک آفلاین می‌شود و پیشنهاد سفارش نمی‌گیرد.'
          : 'پیک دوباره می‌تواند آنلاین شود و سفارش بگیرد.'
      }
      changes={[{ label: 'وضعیت', before: suspend ? 'فعال' : 'معلق', after: suspend ? 'معلق' : 'فعال' }]}
      confirmLabel={suspend ? 'تعلیق پیک' : 'فعال‌سازی پیک'}
      tone={suspend ? 'danger' : 'primary'}
      successMessage={suspend ? 'پیک معلق شد.' : 'پیک فعال شد.'}
      submit={(confirm, key) =>
        adminApi().PUT('/admin/couriers/{id}/suspension', {
          params: { path: { id: c.id }, header: { 'Idempotency-Key': key } },
          body: { suspended: suspend, ...confirm },
        })
      }
      onDone={onDone}
      onClose={onClose}
      onReload={onDone}
    />
  );
}
