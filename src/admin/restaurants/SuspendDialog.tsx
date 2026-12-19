import { adminApi } from '../auth/session';
import { RiskyActionDialog } from '../components/RiskyActionDialog';

/** Suspend / reactivate one restaurant: the shared risky-action flow (reason + password, audited). */
export function SuspendDialog(props: {
  restaurant: { id: string; name: string; status: 'ACTIVE' | 'SUSPENDED' };
  onDone: () => void;
  onClose: () => void;
}) {
  const { restaurant: r, onDone, onClose } = props;
  const suspend = r.status === 'ACTIVE';
  return (
    <RiskyActionDialog
      title={`${suspend ? 'تعلیق' : 'فعال‌سازی'} ${r.name}`}
      text={
        suspend
          ? 'تا رفع تعلیق، رستوران آفلاین می‌شود و سفارش جدید نمی‌گیرد.'
          : 'رستوران دوباره می‌تواند سفارش بگیرد.'
      }
      changes={[
        {
          label: 'وضعیت',
          before: suspend ? 'فعال' : 'معلق',
          after: suspend ? 'معلق' : 'فعال',
        },
      ]}
      confirmLabel={suspend ? 'تعلیق رستوران' : 'فعال‌سازی رستوران'}
      tone={suspend ? 'danger' : 'primary'}
      successMessage={suspend ? 'رستوران معلق شد.' : 'رستوران فعال شد.'}
      submit={(confirm, key) =>
        adminApi().PUT('/admin/restaurants/{id}/suspension', {
          params: { path: { id: r.id }, header: { 'Idempotency-Key': key } },
          body: { suspended: suspend, ...confirm },
        })
      }
      onDone={onDone}
      onClose={onClose}
      onReload={onDone}
    />
  );
}
