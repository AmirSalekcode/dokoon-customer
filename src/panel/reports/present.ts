import { formatDecimal, formatMoney, formatNumber, toFaDigits } from '@/lib/format';
import type { Report, Settlement } from '../api/types';
import { DUE_LABEL, dueKind, minus, signedMoney } from './finance';
import { BRAND } from '@/brand';

/*
 * View mapping of reports and settlements. Pure formatting: amounts, counts, percentages and comparison
 * texts are shown exactly as the server sent them (D-94, D-95); nothing is calculated here.
 */

const D_WALLET = 'M4 7h15a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h12M16 14h2';
const D_RECEIPT = 'M7 3h10a1 1 0 0 1 1 1v17l-3-2-3 2-3-2-3 2V4a1 1 0 0 1 1-1zM9 8h6M9 12h6';
const D_BARS = 'M5 20V11M12 20V5M19 20v-7';
const D_CLOCK = 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2';
export const D_SETTLE = D_WALLET;

export interface StatView {
  key: string;
  label: string;
  value: string;
  sub?: string;
  d: string;
}

/** Comparison with the previous period: the server's text, with Persian digits. */
const delta = (r: Report, k: string, unit: (n: number) => string) => {
  const text = r.deltas?.[k];
  if (!text) return undefined;
  // The server may send only the signed difference («-9488000», note 110): say it in words.
  if (!/^[+-]?\d+$/.test(text)) return toFaDigits(text).replace(/%/g, '٪');
  const n = Number(text);
  return n === 0 ? 'بدون تغییر' : `${unit(Math.abs(n))} ${n > 0 ? 'بیشتر' : 'کمتر'}`;
};
const orders = (n: number) => `${formatNumber(n)} سفارش`;
const minutes = (n: number) => `${formatNumber(n)} دقیقه`;

export function statCards(r: Report): StatView[] {
  return [
    {
      key: 'revenue',
      label: 'درآمد',
      value: formatMoney(r.revenue ?? 0),
      sub: delta(r, 'revenue', formatMoney),
      d: D_WALLET,
    },
    {
      key: 'orders',
      label: 'تعداد سفارش',
      value: formatNumber(r.orders ?? 0),
      sub: delta(r, 'orders', orders),
      d: D_RECEIPT,
    },
    {
      key: 'avgOrder',
      label: 'میانگین هر سفارش',
      value: formatMoney(r.avgOrder ?? 0),
      sub: delta(r, 'avgOrder', formatMoney),
      d: D_BARS,
    },
    {
      key: 'avgPrepMinutes',
      label: 'زمان آماده‌سازی',
      value: `${formatNumber(r.avgPrepMinutes ?? 0)} دقیقه`,
      sub: delta(r, 'avgPrepMinutes', minutes),
      d: D_CLOCK,
    },
  ];
}

export const CHART_TITLE: Record<string, string> = {
  today: 'سفارش‌ها در ساعت‌های امروز',
  week: 'سفارش‌ها در روزهای این هفته',
  month: 'سفارش‌ها در هفته‌های این ماه',
};

/** Bars as sent; the last one (current hour/day/week) is highlighted. */
export function chartBars(r: Report) {
  const list = r.chart ?? [];
  return list.map((b, i) => ({
    label: toFaDigits(b.label ?? ''),
    value: b.value ?? 0,
    valueText: formatNumber(b.value ?? 0),
    on: i === list.length - 1,
  }));
}

export const topFoodRows = (r: Report) =>
  (r.topFoods ?? []).map((f, i) => ({
    label: `${toFaDigits(i + 1)}. ${f.name ?? ''}`,
    value: `${formatNumber(f.qty ?? 0)} پرس`,
  }));

const dateFmt = new Intl.DateTimeFormat('fa-IR', { day: 'numeric', month: 'long', year: 'numeric' });
const dateText = (iso?: string) => {
  const t = Date.parse(iso ?? '');
  return Number.isNaN(t) ? '' : dateFmt.format(t);
};

export const SETTLE_STATUS: Record<NonNullable<Settlement['status']>, string> = {
  open: 'دوره‌ی جاری · هنوز بسته نشده',
  pending: 'در انتظار واریز',
  paid: 'واریز شد',
};

/** The commission rate stored in this settlement (read-only, D-95), for the list. */
const rateText = (s: Settlement) =>
  typeof s.commissionPercent === 'number' ? ` · کمیسیون ${formatDecimal(s.commissionPercent)}٪` : '';

/** The server names the running period in English («Open settlement»). */
export const settlementTitle = (s: Settlement) =>
  s.status === 'open' && !/[آ-ی]/.test(s.title ?? '') ? 'دوره‌ی جاری' : toFaDigits(s.title ?? '');

export function settlementRow(s: Settlement) {
  const paid = s.status === 'paid';
  const status = paid && s.paidAt ? `واریز شد · ${dateText(s.paidAt)}` : SETTLE_STATUS[s.status ?? 'pending'];
  return {
    title: settlementTitle(s),
    sub: (s.netKind === 'debt' ? `بدهی به ${BRAND.name} · ` : '') + status + rateText(s),
    meta: formatMoney(Math.abs(s.net ?? s.netPayable ?? 0)),
    dot: !paid,
  };
}

/**
 * Detail rows (KAN-266): gross − commission − Dokoon courier fee − cash the restaurant received ± adjustments
 * − debt carried in = net. Every figure is the server's; the commission rate is the one stored in this
 * settlement (read-only, D-95). Negative net = debt carried to the next period.
 */
export function settlementRows(s: Settlement) {
  const rows = [
    { label: 'فروش آنلاین', value: formatMoney(s.onlineSales ?? 0) },
    {
      label: 'فروش نقدی',
      value: formatMoney(s.cashSales ?? 0),
    },
    { label: 'جمع کل سفارش‌ها (با ارسال)', value: formatMoney(s.grossTotal ?? 0) },
    {
      label: `کمیسیون ${BRAND.name} (${formatDecimal(s.commissionPercent ?? 0)}٪)`,
      value: minus(s.commissionAmount ?? 0),
    },
    { label: `هزینه‌ی پیک ${BRAND.name}`, value: minus(s.loghmechiCourierFees ?? 0) },
    ...(s.courierCommission ? [{ label: 'کمیسیون پیک شما', value: minus(s.courierCommission) }] : []),
    { label: 'نقدی که رستوران گرفته', value: minus(s.cashReceivedByRestaurant ?? 0) },
  ];
  if (s.adjustments) rows.push({ label: 'اصلاح بازگشت وجه', value: signedMoney(s.adjustments) });
  // Each rescue difference / fault cost on its own line, with the server's label (D-249, D-251).
  for (const a of s.adjustmentItems ?? [])
    if (a.kind === 'COURIER_RESCUE_DIFF' || a.kind === 'GATEWAY_FEE' || a.kind === 'FAULT_CANCEL_FEE')
      rows.push({ label: a.label, value: signedMoney(a.amount) });
  if (s.debtCarriedIn) rows.push({ label: 'بدهی دوره‌های قبل (کسر شد)', value: minus(s.debtCarriedIn) });
  const kind = s.netKind ?? dueKind(s.net ?? 0);
  rows.push({ label: DUE_LABEL[kind], value: formatMoney(Math.abs(s.net ?? 0)) });
  if (s.debtCarriedOut)
    rows.push({ label: 'بدهی منتقل‌شده به دوره‌ی بعد', value: formatMoney(s.debtCarriedOut) });
  // LTR isolate: «IR62 **** … 4567» keeps its order inside the RTL list.
  rows.push({ label: 'شبای مقصد', value: `\u2066${toFaDigits(s.shebaMasked ?? '')}\u2069` });
  if (s.status === 'paid' && s.paidAt) rows.push({ label: 'تاریخ واریز', value: dateText(s.paidAt) });
  return rows;
}
