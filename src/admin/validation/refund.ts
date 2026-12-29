import { normalizeDigits } from '@/lib/format';
import type { components } from '../api/schema';
import { BRAND } from '@/brand';

/**
 * Refund form (KAN-221, contract `RefundRequest`). There is deliberately NO card, account or Sheba field: a
 * refund goes to the payment's own card through its own gateway reference. The server validates again.
 */
export type RefundPayer = components['schemas']['RefundPayer'];
export type RefundReason = components['schemas']['RefundRequest']['reasonCode'];

export const REFUND_REASONS: readonly { value: RefundReason; label: string }[] = [
  { value: 'missing_or_wrong', label: 'غذای کم یا اشتباه' },
  { value: 'quality', label: 'کیفیت غذا' },
  { value: 'late', label: 'تأخیر در تحویل' },
  { value: 'courier_issue', label: `مشکل پیک ${BRAND.name}` },
  { value: 'other', label: 'سایر' },
];
export const PAYER_LABEL: Record<RefundPayer, string> = { RESTAURANT: 'رستوران', LOGHMECHI: BRAND.name };

/** Preselected payer from the reason (contract text); the admin may change it. `other` has none. */
export const DEFAULT_PAYER: Record<RefundReason, RefundPayer | ''> = {
  missing_or_wrong: 'RESTAURANT',
  quality: 'RESTAURANT',
  late: 'LOGHMECHI',
  courier_issue: 'LOGHMECHI',
  other: '',
};

export interface RefundForm {
  mode: 'FULL' | 'PARTIAL';
  amount: string;
  payer: RefundPayer | '';
  reasonCode: RefundReason | '';
}
export type RefundErrors = Partial<Record<keyof RefundForm, string>>;
export interface RefundRules {
  /** Server value: the most that can still be refunded. */
  refundable: number;
  /** Gateway capability from the server. */
  canPartial: boolean;
  /** False when the payment has no order (nobody but Dokoon can pay). */
  needsPayer: boolean;
}
export interface RefundValues {
  amount: number;
  payer: RefundPayer;
  reasonCode: RefundReason;
}

export const AMOUNT_MSG = (max: number) =>
  `مبلغ را به‌صورت عدد صحیح و بین ۱ تا ${max.toLocaleString('fa-IR')} تومان وارد کنید.`;
export const PAYER_MSG = `مشخص کنید هزینه‌ی بازپرداخت با رستوران است یا ${BRAND.name}.`;
export const REASON_CODE_MSG = 'دلیل بازپرداخت را انتخاب کنید.';
export const PARTIAL_MSG = 'این درگاه بازپرداخت جزئی را پشتیبانی نمی‌کند؛ فقط بازپرداخت کامل ممکن است.';

export function parseRefund(
  f: RefundForm,
  rules: RefundRules,
): { ok: true; data: RefundValues } | { ok: false; errors: RefundErrors } {
  const errors: RefundErrors = {};
  let amount = rules.refundable;
  if (f.mode === 'PARTIAL') {
    if (!rules.canPartial) errors.mode = PARTIAL_MSG;
    const t = normalizeDigits(f.amount).replace(/[,٬\s]/g, '');
    amount = /^\d{1,12}$/.test(t) ? Number(t) : 0;
    if (amount < 1 || amount > rules.refundable) errors.amount = AMOUNT_MSG(rules.refundable);
  } else if (rules.refundable < 1) errors.amount = AMOUNT_MSG(rules.refundable);
  if (!f.reasonCode) errors.reasonCode = REASON_CODE_MSG;
  const payer = rules.needsPayer ? f.payer : 'LOGHMECHI';
  if (!payer) errors.payer = PAYER_MSG;
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    data: { amount, payer: payer as RefundPayer, reasonCode: f.reasonCode as RefundReason },
  };
}
