import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, type ErrorKind } from '@/api/errors';
import { newKey } from '@/api/idempotency';
import type { AttachmentRulesLike, SupportHoursLike, TicketStatus } from './support';

/**
 * App-neutral support client (KAN-269, D-212): the restaurant panel and the courier app give the shared
 * support pages (`SupportPages`) the same small interface over their own contract. Nothing here knows an
 * endpoint or a default value (D-221): phones, hours, reasons, FAQ and limits all come from the server.
 */
export interface SupportSettingsView {
  phone: string | null;
  /** Restaurants only: the line used inside an order; null → `phone`. */
  restaurantPriorityPhone?: string | null;
  workingHours: SupportHoursLike | null;
  isOpenNow: boolean | null;
  nextOpenAt: string | null;
  activeOrderGraceMinutes: number;
  attachments: AttachmentRulesLike;
}
export interface TicketReasonItem {
  code: string;
  label: string;
  orderRequired?: boolean;
}
export interface TicketSummaryView {
  id: string;
  number: string;
  reasonLabel?: string;
  status: TicketStatus;
  orderNumber?: string | null;
  lastMessagePreview?: string;
  unread?: boolean;
}
export interface TicketDetailItem extends TicketSummaryView {
  reasonCode?: string;
  messages: {
    id: string;
    author: 'me' | 'support';
    text: string;
    createdAt: string;
    attachments?: { id: string; url: string }[];
  }[];
}
export interface FaqEntry {
  q: string;
  a: string;
}

/** One ticket write: `key` is the Idempotency-Key of this attempt. */
export interface SupportApi {
  settings(): Promise<SupportSettingsView>;
  /** Omitted when the app has no FAQ endpoint. */
  faq?(): Promise<FaqEntry[]>;
  reasons(): Promise<TicketReasonItem[]>;
  tickets(): Promise<TicketSummaryView[]>;
  ticket(id: string): Promise<TicketDetailItem>;
  create(
    key: string,
    body: { reasonCode: string; text: string; attachmentIds: string[]; orderId: string | null },
  ): Promise<TicketDetailItem>;
  reply(id: string, key: string, body: { text: string; attachmentIds: string[] }): Promise<TicketDetailItem>;
  upload(file: File): Promise<{ id: string }>;
}

/** A business answer of the server (422, 429, …) with its Persian message. */
export class SupportError extends Error {}

/** openapi-fetch result → data, or a SupportError with the server's message. Network/5xx stay ApiErrors. */
export function unwrapSupport<T>(r: { data?: T; error?: unknown }, fallback = 'ارسال انجام نشد.'): T {
  if (r.error === undefined && r.data !== undefined) return r.data;
  const m = (r.error as { message?: unknown } | undefined)?.message;
  throw new SupportError(typeof m === 'string' && m.trim() ? m : fallback);
}

const OFFLINE = 'اتصال برقرار نشد؛ متن و عکس‌ها نگه داشته شد. دوباره تلاش کنید.';
export type SendOutcome = { ok: true } | { ok: false; message: string };

/**
 * Runs a ticket write with one Idempotency-Key per attempt: kept across a network/5xx retry (the server
 * replays the first result), renewed after a definite answer. Full-page kinds that are not a temporary
 * failure (401/403/404) go to `onFullPage`; the draft stays mounted underneath.
 */
export function useTicketSender(onFullPage: (kind: ErrorKind) => void) {
  const key = useRef(newKey());
  return async <T>(call: (key: string) => Promise<T>, onData: (data: T) => void): Promise<SendOutcome> => {
    try {
      const data = await call(key.current);
      key.current = newKey();
      onData(data);
      return { ok: true };
    } catch (e) {
      if (e instanceof SupportError) {
        key.current = newKey();
        return { ok: false, message: e.message };
      }
      if (e instanceof ApiError && (e.kind === 'e401' || e.kind === 'e403' || e.kind === 'e404')) {
        key.current = newKey();
        onFullPage(e.kind);
      }
      return { ok: false, message: OFFLINE };
    }
  };
}

export type Loaded<T> =
  { status: 'loading' } | { status: 'error'; error: unknown } | { status: 'success'; data: T };

/** Small loader: runs `fn` when `deps` change, `reload()` runs it again. A stale answer is dropped. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]): Loaded<T> & { reload: () => void } {
  const [state, setState] = useState<Loaded<T>>({ status: 'loading' });
  const [n, setN] = useState(0);
  const latest = useRef(fn);
  useEffect(() => {
    latest.current = fn;
  });
  useEffect(() => {
    let live = true;
    // Keep what is on screen while a refresh runs (back to the list after a ticket).
    void Promise.resolve().then(() => {
      if (live) setState((s) => (s.status === 'success' ? s : { status: 'loading' }));
    });
    latest.current().then(
      (data) => live && setState({ status: 'success', data }),
      (error: unknown) => live && setState({ status: 'error', error }),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, n]);
  const reload = useCallback(() => setN((v) => v + 1), []);
  return { ...state, reload };
}
