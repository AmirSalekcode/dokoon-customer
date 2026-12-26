import type { components } from '../api/schema';
import { BRAND } from '@/brand';

export type PaymentState = components['schemas']['PaymentState'];
export type MismatchType = components['schemas']['PaymentMismatchType'];
export type PaymentAction = components['schemas']['PaymentAction'];
export type Tone = 'ink' | 'red';

/**
 * The one map of the seven payment states → label + tone + one line of what it means (KAN-220, prototype
 * `PAY2`). Typed as a full Record so a new server state fails the build until it is added here. Domain rule:
 * only the online gateway and cash exist (no card-to-card), and an order reaches the restaurant only after the
 * gateway verified the payment.
 */
export const PAYMENT_STATES: Record<PaymentState, { label: string; tone: Tone; hint: string }> = {
  SUCCESS: {
    label: 'تأیید و ثبت شد',
    tone: 'ink',
    hint: 'درگاه پرداخت را تأیید کرده و سفارش برای رستوران رفته است.',
  },
  PENDING: {
    label: 'در انتظار نتیجه‌ی درگاه',
    tone: 'red',
    hint: 'نتیجه‌ی پرداخت هنوز از درگاه نیامده؛ سفارش به رستوران نمی‌رود.',
  },
  FAILED: {
    label: 'ناموفق، پولی کسر نشد',
    tone: 'ink',
    hint: 'سفارش ثبت نمی‌شود؛ مشتری می‌تواند دوباره پرداخت کند.',
  },
  CHARGED_UNVERIFIED: {
    label: 'کسر شد، تأیید نشد',
    tone: 'red',
    hint: 'از حساب مشتری کسر شده ولی درگاه تأیید نداده؛ سفارش به رستوران نمی‌رود.',
  },
  REFUND_PENDING: {
    label: 'بازگشت به کارت در جریان',
    tone: 'red',
    hint: 'بازپرداخت به همان کارت ثبت شده و منتظر تأیید بانک است.',
  },
  REFUNDED: { label: 'به کارت مشتری برگشت', tone: 'ink', hint: 'مبلغ به همان کارت برگشته است.' },
  CASH: { label: 'نقدی', tone: 'ink', hint: 'پرداخت آنلاین نیست؛ پول نقد هنگام تحویل گرفته می‌شود.' },
};
export const PAYMENT_STATE_ORDER = Object.keys(PAYMENT_STATES) as PaymentState[];

export const MISMATCH_LABEL: Record<MismatchType, string> = {
  CHARGED_WITHOUT_ORDER: 'کسر شد ولی سفارش ثبت نشد',
  VERIFIED_WITHOUT_SETTLEMENT: 'تأیید شد ولی تسویه نرسید',
  DUPLICATE: 'پرداخت تکراری',
};
export const MISMATCH_STATUS_LABEL = { OPEN: 'باز', CHASING: 'در پیگیری', RESOLVED: 'حل شد' } as const;

export const ACTION_LABEL: Record<PaymentAction, string> = {
  INQUIRY: 'استعلام از درگاه',
  REFUND: 'بازپرداخت به همان کارت',
};

/** The card as the page shows it: bank + the server-masked number only, never a full number. */
export function cardText(p: { bank: string | null; cardMasked: string | null }): string {
  if (!p.cardMasked) return '—';
  return p.bank ? `${p.cardMasked} · ${p.bank}` : p.cardMasked;
}

/** A full card number has no «•»/«*» mask: a value like that must never be shown or kept. */
export const isMaskedCard = (v: string) => /[•*]/.test(v);

/**
 * What each mismatch type means and the usual next step (prototype `ruleOf`). The buttons a row offers are NOT
 * from here: they are the payment's own `actions` from the server (inquiry, refund).
 */
export const MISMATCH_RULES: Record<MismatchType, { rule: string; next: string }> = {
  CHARGED_WITHOUT_ORDER: {
    rule: 'از حساب مشتری کسر شده ولی سفارشی ثبت نشده. خطا از سمت ماست.',
    next: 'بازپرداخت کامل به همان کارت، حداکثر ظرف ۲۴ ساعت.',
  },
  VERIFIED_WITHOUT_SETTLEMENT: {
    rule: `پرداخت تأیید شده و سفارش عادی است ولی پول هنوز به حساب ${BRAND.name} نرسیده.`,
    next: 'با درگاه پیگیری کنید؛ سهم رستوران بدون انتظار پرداخت می‌شود و مغایرت تا رسیدن پول باز می‌ماند.',
  },
  DUPLICATE: {
    rule: 'برای یک سفارش دو پرداخت معتبر ثبت شده است.',
    next: 'یک پرداخت می‌ماند و مبلغ دیگری به همان کارت برمی‌گردد.',
  },
};
