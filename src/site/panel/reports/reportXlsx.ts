import type { Period, Report } from '@/panel/public';
import { buildXlsx, XLSX_MIME, type XlsxCell, type XlsxSheet } from '@/lib/xlsx';

/**
 * The period report as an Excel file for the restaurant's accounting (KAN-169, D-158): the data is the
 * server's `GET /r/reports?period=` answer, the file is built in the browser with `src/lib/xlsx.ts` (no
 * library, no export endpoint), like the settlement statements of `src/panel/reports/export.ts`.
 * Every number is copied as a numeric cell (integer toman, counts, minutes); nothing is calculated here.
 * Dates are Persian (Jalali) text plus the ISO date. The orders sheet stays header-only until the contract
 * has the orders of a period (contract note 48).
 */

/** Report fields this file reads (checked against the OpenAPI by a contract test). */
export const REPORT_FIELDS = [
  'revenue',
  'orders',
  'avgOrder',
  'avgPrepMinutes',
  'deltas',
  'chart.label',
  'chart.value',
  'topFoods.name',
  'topFoods.qty',
] as const;

const PERIOD_TEXT: Record<Period, string> = { today: 'امروز', week: 'این هفته', month: 'این ماه' };
const BUCKET: Record<Period, string> = { today: 'ساعت', week: 'روز', month: 'هفته' };

export const ORDERS_HEADER = [
  'شماره‌ی سفارش',
  'تاریخ',
  'تاریخ (میلادی)',
  'مبلغ (تومان)',
  'روش پرداخت',
  'وضعیت',
];

const jalali = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: 'Asia/Tehran',
});
const iso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' });

const num = (n: number | undefined): XlsxCell => (typeof n === 'number' ? n : null);
const delta = (r: Report, k: string): XlsxCell => r.deltas?.[k] ?? '';

export function reportSheets(r: Report, period: Period, now = new Date()): XlsxSheet[] {
  return [
    {
      name: 'خلاصه',
      widths: [32, 20, 30],
      rows: [
        ['شرح', 'مقدار', 'مقایسه با دوره‌ی قبل'],
        ['بازه', PERIOD_TEXT[period]],
        ['تاریخ گزارش', jalali.format(now)],
        ['تاریخ گزارش (میلادی)', iso.format(now)],
        ['درآمد (تومان)', num(r.revenue), delta(r, 'revenue')],
        ['تعداد سفارش', num(r.orders), delta(r, 'orders')],
        ['میانگین هر سفارش (تومان)', num(r.avgOrder), delta(r, 'avgOrder')],
        ['میانگین زمان آماده‌سازی (دقیقه)', num(r.avgPrepMinutes), delta(r, 'avgPrepMinutes')],
      ],
    },
    {
      name: 'تفکیک',
      widths: [16, 16],
      rows: [[BUCKET[period], 'تعداد سفارش'], ...(r.chart ?? []).map((b) => [b.label ?? '', num(b.value)])],
    },
    {
      name: 'پرفروش‌ها',
      widths: [8, 32, 14],
      rows: [
        ['رتبه', 'غذا', 'تعداد (پرس)'],
        ...(r.topFoods ?? []).map((f, i) => [i + 1, f.name ?? '', num(f.qty)]),
      ],
    },
    { name: 'سفارش‌ها', widths: [18, 14, 14, 16, 14, 16], rows: [ORDERS_HEADER] },
  ];
}

export function reportXlsx(r: Report, period: Period, now = new Date()): Blob {
  return new Blob([buildXlsx(reportSheets(r, period, now)) as BlobPart], { type: XLSX_MIME });
}
