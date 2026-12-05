import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import type { Report } from '@/panel/public';
import { readXlsx } from '@/test/xlsxRead';
import { ORDERS_HEADER, REPORT_FIELDS, reportSheets, reportXlsx } from './reportXlsx';

// KAN-169 (D-158): the period report as an Excel file built in the browser from GET /r/reports.
const report: Report = {
  period: 'week',
  revenue: 31_200_000,
  orders: 112,
  // Deliberately not revenue / orders: the file must copy the server's value, not recompute it.
  avgOrder: 279_999,
  avgPrepMinutes: 21,
  deltas: { revenue: '+8% نسبت به هفته‌ی قبل' },
  chart: [
    { label: 'ش', value: 14 },
    { label: 'ی', value: 0 },
  ],
  topFoods: [
    { name: 'چلوکباب کوبیده', qty: 40 },
    { name: 'جوجه', qty: 22 },
  ],
};
const now = new Date('2026-12-05T08:00:00Z');

const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());

describe('report workbook', () => {
  it('has four RTL sheets: summary, breakdown, best sellers, orders', async () => {
    const blob = reportXlsx(report, 'week', now);
    expect(blob.type).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    const sheets = readXlsx(await bytes(blob));
    expect(sheets.map((s) => s.name)).toEqual(['خلاصه', 'تفکیک', 'پرفروش‌ها', 'سفارش‌ها']);
    expect(sheets.every((s) => s.rtl)).toBe(true);
  });

  it('summary copies the server numbers as numeric cells, with Jalali and ISO dates', async () => {
    const [summary] = readXlsx(await bytes(reportXlsx(report, 'week', now)));
    const row = (label: string) => summary.rows.find((r) => r[0]?.value === label);
    expect(row('درآمد (تومان)')?.[1]).toMatchObject({ type: 'n', value: 31_200_000 });
    expect(row('درآمد (تومان)')?.[2]).toMatchObject({ type: 's', value: '+8% نسبت به هفته‌ی قبل' });
    expect(row('تعداد سفارش')?.[1]).toMatchObject({ type: 'n', value: 112 });
    expect(row('میانگین هر سفارش (تومان)')?.[1]).toMatchObject({ type: 'n', value: 279_999 });
    expect(row('میانگین زمان آماده‌سازی (دقیقه)')?.[1]).toMatchObject({ type: 'n', value: 21 });
    expect(row('بازه')?.[1].value).toBe('این هفته');
    expect(row('تاریخ گزارش')?.[1].value).toMatch(/^۱۴۰۵\/۰۹\/۱۴$/);
    expect(row('تاریخ گزارش (میلادی)')?.[1].value).toBe('2026-12-05');
  });

  it('breakdown and best sellers keep the server order; counts are numbers', async () => {
    const [, breakdown, top] = readXlsx(await bytes(reportXlsx(report, 'week', now)));
    expect(breakdown.rows[0].map((c) => c.value)).toEqual(['روز', 'تعداد سفارش']);
    expect(breakdown.rows.slice(1).map((r) => r.map((c) => c.value))).toEqual([
      ['ش', 14],
      ['ی', 0],
    ]);
    expect(breakdown.rows[2][1].type).toBe('n');
    expect(top.rows.slice(1).map((r) => r.map((c) => c.value))).toEqual([
      [1, 'چلوکباب کوبیده', 40],
      [2, 'جوجه', 22],
    ]);
  });

  it('the breakdown column follows the period', () => {
    expect(reportSheets(report, 'today', now)[1].rows[0][0]).toBe('ساعت');
    expect(reportSheets(report, 'month', now)[1].rows[0][0]).toBe('هفته');
  });

  it('orders stays header-only until the contract has the orders of a period', async () => {
    const orders = readXlsx(await bytes(reportXlsx(report, 'week', now)))[3];
    expect(orders.rows).toHaveLength(1);
    expect(orders.rows[0].map((c) => c.value)).toEqual(ORDERS_HEADER);
  });

  it('an empty report still opens with all four sheets', async () => {
    const sheets = readXlsx(await bytes(reportXlsx({ period: 'today' }, 'today', now)));
    expect(sheets).toHaveLength(4);
    expect(sheets[1].rows).toHaveLength(1);
  });
});

describe('contract', () => {
  it('every report field the file uses exists in the restaurant OpenAPI', () => {
    const doc = parse(
      readFileSync(path.resolve(__dirname, '../../../../restaurant/dokoon-restaurant-openapi.yaml'), 'utf8'),
    ) as {
      paths: Record<string, { get: { parameters: { name: string; schema: { enum: string[] } }[] } }>;
      components: { schemas: { Report: { properties: Record<string, { items?: { properties: object } }> } } };
    };
    const props = doc.components.schemas.Report.properties;
    for (const f of REPORT_FIELDS) {
      const [top, sub] = f.split('.');
      expect(props, f).toHaveProperty(top);
      if (sub) expect(props[top].items?.properties, f).toHaveProperty(sub);
    }
    const period = doc.paths['/r/reports'].get.parameters.find((p) => p.name === 'period')!;
    expect(period.schema.enum).toEqual(['today', 'week', 'month']);
  });
});
