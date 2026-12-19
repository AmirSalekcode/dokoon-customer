import { normalizePhone } from '@/lib/format';

/**
 * The search text sent to the server (KAN-226). A phone typed with Persian or Arabic digits, spaces or dashes
 * («۰۹۱۳ ۱۲۳-۴۵۶۷») is sent as plain ASCII digits so the server can match the full number; a name is sent as typed.
 */
export function customerSearch(input: string): string | undefined {
  const text = input.trim();
  if (!text) return undefined;
  if (/^[\d۰-۹٠-٩\s-]+$/.test(text)) return normalizePhone(text);
  return text;
}
