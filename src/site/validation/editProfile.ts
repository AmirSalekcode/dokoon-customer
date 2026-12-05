import { z } from 'zod';

/**
 * The account's profile form (`PATCH /me`, KAN-158): the name only — the contract has no e-mail and the
 * phone changes only through support (docs/contract-notes.md 50). The server validates again.
 */
z.config({ jitless: true });

const NAME_MSG = 'نام را کامل بنویسید (۲ تا ۶۰ نویسه)';
const schema = z.object({
  name: z
    .string()
    .transform((v) => v.trim().replace(/\s+/g, ' '))
    .pipe(z.string().min(2, NAME_MSG).max(60, NAME_MSG)),
});

export type EditProfileResult =
  { ok: true; body: { name: string } } | { ok: false; errors: { name?: string } };

export function validateEditProfile(v: { name: string }): EditProfileResult {
  const r = schema.safeParse(v);
  if (r.success) return { ok: true, body: r.data };
  return { ok: false, errors: { name: r.error.issues[0]?.message } };
}

/**
 * Field messages of a `422 VALIDATION` answer: `details.fields` (customer `Error`, note 50) or the
 * restaurant-style `fields`. Only string values are kept.
 */
export function fieldErrorsOf(err: unknown): Record<string, string> {
  if (!err || typeof err !== 'object') return {};
  const e = err as { details?: unknown; fields?: unknown };
  const details = e.details && typeof e.details === 'object' ? (e.details as { fields?: unknown }) : {};
  const fields = details.fields ?? e.fields;
  if (!fields || typeof fields !== 'object') return {};
  return Object.fromEntries(
    Object.entries(fields).filter((kv): kv is [string, string] => typeof kv[1] === 'string'),
  );
}
