import { Dialog, type DialogProps } from '@/components/base/Dialog';

/** A confirmation on the site: an outside click never answers it (Escape and «انصراف» cancel). */
export function SiteConfirm(props: Omit<DialogProps, 'dismissOnScrim'>) {
  return <Dialog {...props} dismissOnScrim={false} />;
}
