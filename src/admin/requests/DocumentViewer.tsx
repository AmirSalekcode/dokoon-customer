import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/base/Button';
import type { components } from '../api/schema';
import { adminApi } from '../auth/session';
import { AdminDialog } from '../components/AdminDialog';
import d from '../components/AdminDialog.module.css';
import { safeImageUrl } from '../pickers/safeImageUrl';
import s from './requests.module.css';

type Doc = components['schemas']['RegistrationDocument'];

/** The signed URL is asked for again this long before it expires, and after a failed load (at most this many tries). */
const REFRESH_BEFORE_MS = 5_000;
export const MAX_TRIES = 3;

/**
 * Opens one private document through a short-lived signed URL (KAN-225). Every opening asks the server for a
 * new URL (the server logs the view); the URL lives only in this component's state — never in storage or
 * the address bar. An expired or failing URL is replaced by a fresh one, up to MAX_TRIES times.
 */
export function DocumentViewer(props: { requestId: string; doc: Doc; onClose: () => void }) {
  const { requestId, doc, onClose } = props;
  const [view, setView] = useState<{ url: string; expiresAt: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const tries = useRef(1); // the first fetch counts
  const [round, setRound] = useState(0);

  const fetchUrl = useCallback(() => {
    if (tries.current >= MAX_TRIES) {
      setView(null);
      setFailed(true);
      return;
    }
    tries.current += 1;
    setRound((n) => n + 1);
  }, []);

  useEffect(() => {
    const ctl = new AbortController();
    adminApi()
      .POST('/admin/registration-requests/{id}/documents/{docKey}/view-url', {
        params: { path: { id: requestId, docKey: doc.key } },
        signal: ctl.signal,
      })
      .then(
        ({ data }) => {
          if (ctl.signal.aborted) return;
          const url = safeImageUrl(data?.url);
          if (!data || !url) return setFailed(true);
          setFailed(false);
          setView({ url, expiresAt: Date.parse(data.expiresAt) });
        },
        () => !ctl.signal.aborted && setFailed(true),
      );
    return () => ctl.abort();
  }, [requestId, doc.key, round]);

  // An URL that is about to expire (or already has) is replaced before the admin sees a broken picture.
  useEffect(() => {
    if (!view) return;
    const wait = Math.max(0, view.expiresAt - Date.now() - REFRESH_BEFORE_MS);
    const t = setTimeout(fetchUrl, wait);
    return () => clearTimeout(t);
  }, [view, fetchUrl]);

  const retry = () => {
    tries.current = 1;
    setFailed(false);
    setRound((n) => n + 1);
  };

  return (
    <AdminDialog title={doc.label} onClose={onClose}>
      <div className={s.view}>
        {failed ? (
          <>
            <p className={d.text} role="alert">
              مدرک باز نشد؛ لینک امن منقضی شده یا اتصال قطع است.
            </p>
            <Button onClick={retry}>دریافت لینک تازه</Button>
          </>
        ) : view ? (
          doc.type === 'IMAGE' ? (
            <img
              className={s.img}
              src={view.url}
              alt={doc.label}
              referrerPolicy="no-referrer"
              onError={fetchUrl}
            />
          ) : (
            <a href={view.url} target="_blank" rel="noopener noreferrer">
              باز کردن فایل
            </a>
          )
        ) : (
          <p className={d.text}>در حال دریافت لینک امن…</p>
        )}
        <p className={d.text}>این لینک کوتاه‌مدت است و هر مشاهده در گزارش فعالیت ثبت می‌شود.</p>
      </div>
      <div className={d.actions}>
        <Button variant="secondary" onClick={onClose}>
          بستن
        </Button>
      </div>
    </AdminDialog>
  );
}
