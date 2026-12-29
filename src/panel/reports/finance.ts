import { formatDecimal, formatMoney } from '@/lib/format';
import type { DebtBalance, OrderFinance } from '../api/types';
import { BRAND } from '@/brand';

/*
 * Finance view mapping (KAN-266, D-209, D-210, D-219). Every amount is the server's; this file only
 * formats it. The only "arithmetic" is the sign shown in front of a deduction and |due| for a debt.
 */

export type DueKind = 'due' | 'debt' | 'zero';

export const dueKind = (n: number): DueKind => (n > 0 ? 'due' : n < 0 ? 'debt' : 'zero');
export const DUE_LABEL: Record<DueKind, string> = {
  due: `طلب شما از ${BRAND.name}`,
  debt: `بدهی شما به ${BRAND.name}`,
  zero: 'تسویه‌شده',
};

export const minus = (n: number) => (n ? `− ${formatMoney(n)}` : formatMoney(0));
/** A signed server amount: «− X» for a decrease, «+ X» for an increase. */
export const signedMoney = (n: number) =>
  n < 0 ? `− ${formatMoney(-n)}` : n > 0 ? `+ ${formatMoney(n)}` : formatMoney(0);

export interface FinanceView {
  rows: {
    key: 'gross' | 'commission' | 'courier' | 'courierCommission' | 'cash';
    label: string;
    value: string;
  }[];
  adjustments: { label: string; value: string }[];
  due: { kind: DueKind; label: string; value: string };
}

export function orderFinanceView(f: OrderFinance): FinanceView {
  const kind = dueKind(f.restaurantDue);
  return {
    rows: [
      { key: 'gross', label: 'جمع کل سفارش (با ارسال)', value: formatMoney(f.grossTotal) },
      {
        key: 'commission',
        label: `کمیسیون ${BRAND.name} (${formatDecimal(f.commissionRate)}٪)`,
        value: minus(f.commission),
      },
      { key: 'courier', label: `هزینه‌ی پیک ${BRAND.name}`, value: minus(f.loghmechiCourierFee) },
      // Only orders sent by the restaurant's own courier carry it (D-258).
      ...(f.courierCommission
        ? [{ key: 'courierCommission' as const, label: 'کمیسیون پیک شما', value: minus(f.courierCommission) }]
        : []),
      { key: 'cash', label: 'نقدی که رستوران گرفته', value: minus(f.cashReceivedByRestaurant) },
    ],
    adjustments: (f.adjustments ?? []).map((a) => ({ label: a.label, value: signedMoney(a.amount) })),
    due: { kind, label: DUE_LABEL[kind], value: formatMoney(Math.abs(f.restaurantDue)) },
  };
}

const dateFmt = new Intl.DateTimeFormat('fa-IR', { day: 'numeric', month: 'long' });
export interface DebtView {
  outstanding: string;
  cap: string | null;
  canPay: boolean;
  banner: { tone: 'warn' | 'capped'; text: string } | null;
  offsets: { settlementId: string; amount: string; at: string }[];
}

export function debtView(d: DebtBalance): DebtView {
  let banner: DebtView['banner'] = null;
  if (d.cashDisabled || d.level === 'capped')
    banner = {
      tone: 'capped',
      text: `بدهی شما به ${BRAND.name} به سقف مجاز رسیده است، برای همین پرداخت نقدی سفارش‌های تازه موقتاً بسته است. با پرداخت بدهی، نقدی دوباره باز می‌شود.`,
    };
  else if (d.level === 'warn')
    banner = {
      tone: 'warn',
      text: `بدهی شما از ${d.warnAt != null ? formatMoney(d.warnAt) : 'حد هشدار'} گذشته است و به سقف نزدیک می‌شود. اگر به سقف برسد، پرداخت نقدی سفارش‌های تازه بسته می‌شود.`,
    };
  return {
    outstanding: formatMoney(d.outstanding),
    cap: d.cap != null ? formatMoney(d.cap) : null,
    canPay: d.outstanding > 0,
    banner,
    offsets: (d.lastOffsets ?? []).map((o) => ({
      settlementId: o.settlementId ?? '',
      amount: formatMoney(o.amount ?? 0),
      at: Number.isNaN(Date.parse(o.at ?? '')) ? '' : dateFmt.format(Date.parse(o.at!)),
    })),
  };
}
