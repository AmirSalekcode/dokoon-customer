import { formatNumber, toFaDigits } from '@/lib/format';

/**
 * Before/after of an activity-log entry as plain text (KAN-215). The server sends any JSON value, already
 * masked; the panel never renders it as markup. For two objects only the changed keys are shown.
 */
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** One value as text: empty → «—», numbers and digits in Persian. */
export function auditValue(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'number') return formatNumber(v);
  if (typeof v === 'boolean') return v ? 'بله' : 'خیر';
  if (typeof v === 'string') return toFaDigits(v);
  if (Array.isArray(v)) return v.length ? v.map(auditValue).join('، ') : '—';
  if (isRecord(v)) {
    const parts = Object.entries(v).map(([k, x]) => `${k}: ${auditValue(x)}`);
    return parts.length ? parts.join('، ') : '—';
  }
  return '—';
}

export interface AuditChange {
  /** Field name, or null when the whole value changed. */
  key: string | null;
  before: string;
  after: string;
}

/** What changed between `before` and `after`: per key for two objects, otherwise one line. */
export function auditDiff(before: unknown, after: unknown): AuditChange[] {
  if (isRecord(before) && isRecord(after)) {
    const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
    const changed = keys
      .filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]))
      .map((k) => ({ key: k, before: auditValue(before[k]), after: auditValue(after[k]) }));
    if (changed.length) return changed;
  }
  return [{ key: null, before: auditValue(before), after: auditValue(after) }];
}
