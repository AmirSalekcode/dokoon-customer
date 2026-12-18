import { useRef } from 'react';
import { ApiError } from '@/api/errors';
import { newKey } from '@/api/idempotency';
import type { SendResult } from '@/components/library/TicketComposer';
import { siteApi } from '../auth/session';
import { goUrl } from '../router/router';
import { buildPath } from '../router/routes';

/**
 * Site wiring of the shared support components (KAN-268): ticket photo upload and sends with one
 * Idempotency-Key per attempt (kept across a network/5xx retry, new after a definite answer). Mirrors
 * `src/features/supportApi.ts` of the customer app, over the site's cookie-session client.
 */
const OFFLINE = 'اتصال برقرار نشد؛ متن و عکس‌ها نگه داشته شد. دوباره تلاش کنید.';

const message = (error: unknown, fallback: string) => {
  const m = (error as { message?: unknown } | undefined)?.message;
  return typeof m === 'string' && m.trim() ? m : fallback;
};

/** `POST /uploads` purpose=ticket → upload id. Throws an Error with a Persian message. */
export async function uploadTicketPhoto(file: File): Promise<{ id: string }> {
  const form = new FormData();
  form.append('file', file);
  form.append('purpose', 'ticket');
  try {
    const { data, error } = await siteApi().POST('/uploads', {
      body: form as never,
      bodySerializer: (b: unknown) => b as FormData,
    });
    if (error !== undefined || !data?.id) throw new Error(message(error, 'بارگذاری عکس انجام نشد.'));
    return { id: data.id };
  } catch (e) {
    if (e instanceof ApiError) throw new Error('اتصال برقرار نشد؛ عکس بارگذاری نشد.', { cause: e });
    throw e;
  }
}

/** Runs a ticket write; `call(key)` performs the request with that Idempotency-Key. */
export function useTicketSender() {
  const key = useRef(newKey());
  return async <T>(
    call: (key: string) => Promise<{ data?: T; error?: unknown }>,
    onData: (data: T) => void,
  ): Promise<SendResult> => {
    try {
      const { data, error } = await call(key.current);
      key.current = newKey();
      if (error !== undefined || data === undefined)
        return { ok: false, message: message(error, 'ارسال انجام نشد.') };
      onData(data);
      return { ok: true };
    } catch (e) {
      if (e instanceof ApiError && e.kind === 'e401') {
        key.current = newKey();
        goUrl(buildPath('login', {}, { after: window.location.pathname + window.location.search }));
      }
      return { ok: false, message: OFFLINE };
    }
  };
}
