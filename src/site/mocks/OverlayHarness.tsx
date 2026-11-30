import { useEffect } from 'react';
import { Sheet, SheetHandle } from '@/components/base/Sheet';
import { SiteConfirm } from '../overlay/SiteConfirm';
import { useOverlay } from '../overlay/useOverlay';
import type { OverlayKind } from '../router/routes';

/**
 * Mock builds only: lets E2E open a sample sheet and confirmation (`window.__dkSiteOverlay`) until real
 * pages use overlays. Not part of the production build.
 */
export function OverlayHarness() {
  const { overlay, open, close } = useOverlay();
  useEffect(() => {
    (window as unknown as { __dkSiteOverlay?: (kind: OverlayKind) => void }).__dkSiteOverlay = (kind) =>
      open(kind);
  }, [open]);
  if (overlay?.kind === 'filter') {
    return (
      <Sheet label="نمونه" onClose={close}>
        <SheetHandle />
        <p>نمونه</p>
      </Sheet>
    );
  }
  if (overlay?.kind === 'confirm')
    return <SiteConfirm title="نمونه" confirmLabel="تأیید" onConfirm={close} onCancel={close} />;
  return null;
}
