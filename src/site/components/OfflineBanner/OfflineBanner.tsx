import { useOnline } from '../../lib/useOnline';
import s from './OfflineBanner.module.css';

/** Shown at the top while the browser is offline; the page stays as it is. */
export function OfflineBanner() {
  if (useOnline()) return null;
  return (
    <div className={s.banner} role="status">
      اینترنت متصل نیست
    </div>
  );
}
