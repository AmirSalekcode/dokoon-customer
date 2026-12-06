import { z } from 'zod';
import { formatNumber } from '@/lib/format';

/**
 * The support message (KAN-177): the customer app's limit (1000 characters, not blank). The rule is also in
 * the contract (`POST /support/messages`); the server validates it again.
 */
// zod would probe `new Function`, which the site's Content-Security-Policy forbids and reports.
z.config({ jitless: true });

export const SUPPORT_TEXT_MAX = 1000;

const schema = z
  .string()
  .trim()
  .min(1, 'متن پیام را بنویسید.')
  .max(SUPPORT_TEXT_MAX, `پیام حداکثر ${formatNumber(SUPPORT_TEXT_MAX)} نویسه است.`);

export type SupportResult = { ok: true; body: { text: string } } | { ok: false; error: string };

export function validateSupportMessage(text: string): SupportResult {
  const r = schema.safeParse(text);
  return r.success ? { ok: true, body: { text: r.data } } : { ok: false, error: r.error.issues[0].message };
}
