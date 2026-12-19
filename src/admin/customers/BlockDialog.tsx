import { adminApi } from '../auth/session';
import { RiskyActionDialog } from '../components/RiskyActionDialog';

/** Block / unblock one customer: the shared risky-action flow (reason + password, audited). */
export function BlockDialog(props: {
  customer: { id: string; name: string; status: 'ACTIVE' | 'BLOCKED' };
  onDone: () => void;
  onClose: () => void;
}) {
  const { customer: c, onDone, onClose } = props;
  const block = c.status === 'ACTIVE';
  return (
    <RiskyActionDialog
      title={`${block ? 'مسدود کردن' : 'رفع مسدودی'} ${c.name}`}
      text={
        block
          ? 'مشتری مسدود نمی‌تواند سفارش ثبت کند. دلیل در گزارش فعالیت ثبت می‌شود.'
          : 'مشتری دوباره می‌تواند سفارش ثبت کند.'
      }
      changes={[{ label: 'وضعیت', before: block ? 'فعال' : 'مسدود', after: block ? 'مسدود' : 'فعال' }]}
      confirmLabel={block ? 'مسدود کردن' : 'رفع مسدودی'}
      tone={block ? 'danger' : 'primary'}
      successMessage={block ? 'مشتری مسدود شد.' : 'مسدودی مشتری برداشته شد.'}
      submit={(confirm, key) =>
        adminApi().PUT('/admin/customers/{id}/block', {
          params: { path: { id: c.id }, header: { 'Idempotency-Key': key } },
          body: { blocked: block, ...confirm },
        })
      }
      onDone={onDone}
      onClose={onClose}
      onReload={onDone}
    />
  );
}
