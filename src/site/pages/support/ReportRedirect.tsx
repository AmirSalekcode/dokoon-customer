import { useLayoutEffect, useRef } from 'react';
import { replace, useRouter } from '../../router/router';

/** The old `/orders/:id/report` URL (KAN-268): «گزارش مشکل» became a ticket with the order id (D-212). */
export default function ReportRedirect() {
  const id = useRouter((st) => st.match?.params.id ?? '');
  const done = useRef(false);
  useLayoutEffect(() => {
    // Once: the replaced URL is another route, whose params no longer carry the order id.
    if (done.current) return;
    done.current = true;
    replace('newticket', {}, { order: id });
  }, [id]);
  return null;
}
