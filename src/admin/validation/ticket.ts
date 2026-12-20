import { normalizeDigits } from '@/lib/format';

export const REPLY_MAX = 2000;
export const REPLY_MSG = 'متن پاسخ را بنویسید (حداکثر ۲٬۰۰۰ نویسه).';
export const NOTE_MSG = 'متن یادداشت را بنویسید (حداکثر ۱٬۰۰۰ نویسه).';

/** Reply / internal note text: trimmed, 1…max characters. Returns the text or an error. */
export function parseReply(
  text: string,
  max = REPLY_MAX,
): { ok: true; text: string } | { ok: false; error: string } {
  const t = text.trim();
  if (t.length < 1 || t.length > max) return { ok: false, error: max === REPLY_MAX ? REPLY_MSG : NOTE_MSG };
  return { ok: true, text: t };
}

/** Inbox search: a ticket or order number typed with Persian digits is sent as ASCII; ≤ 40 characters. */
export const searchText = (s: string) => normalizeDigits(s).trim().slice(0, 40);

export type TicketStatus = 'SUBMITTED' | 'IN_REVIEW' | 'ANSWERED';
export const TICKET_STATUS: Record<TicketStatus, { text: string; tone: 'red' | 'amber' | 'ink' }> = {
  SUBMITTED: { text: 'ثبت شد', tone: 'red' },
  IN_REVIEW: { text: 'در حال بررسی', tone: 'amber' },
  ANSWERED: { text: 'پاسخ داده شد', tone: 'ink' },
};
export const ROLE_LABEL = { CUSTOMER: 'مشتری', RESTAURANT: 'رستوران', COURIER: 'پیک' } as const;
