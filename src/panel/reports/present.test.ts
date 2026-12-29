import { describe, expect, it } from 'vitest';
import type { Report, Settlement } from '../api/types';
import { chartBars, settlementRow, settlementRows, statCards, topFoodRows } from './present';
import { BRAND } from '@/brand';

// KAN-68: reports and settlements show the server's numbers only (D-94, D-95).
const report: Report = {
  period: 'today',
  revenue: 1000,
  orders: 3,
  // Deliberately NOT revenue / orders: the view must not recompute it.
  avgOrder: 999,
  avgPrepMinutes: 22,
  deltas: { revenue: '12% بیشتر از دیروز', orders: '2 سفارش بیشتر' },
  chart: [
    { label: '11', value: 2 },
    { label: '12', value: 5 },
  ],
  topFoods: [{ name: 'کوبیده', qty: 9 }],
};

// A server that sends bare differences (note 110).
it('says a bare difference in words', () => {
  const cards = statCards({
    ...report,
    deltas: { revenue: '-9488000', orders: '+2', avgOrder: '0', avgPrepMinutes: '-3' },
  });
  expect(cards.map((c) => c.sub)).toEqual([
    '۹٬۴۸۸٬۰۰۰ تومان کمتر',
    '۲ سفارش بیشتر',
    'بدون تغییر',
    '۳ دقیقه کمتر',
  ]);
});

// Deliberately inconsistent: net ≠ online + cash − commission, and commission ≠ 12% of anything.
const settlement: Settlement = {
  id: 's9',
  title: 'هفته‌ی 4 آبان',
  status: 'paid',
  onlineSales: 1000,
  cashSales: 500,
  commissionPercent: 12.5,
  commissionAmount: 7,
  grossTotal: 2000,
  loghmechiCourierFees: 3,
  cashReceivedByRestaurant: 4,
  adjustments: -5,
  debtCarriedIn: 6,
  debtCarriedOut: 0,
  net: 42,
  netKind: 'due',
  netPayable: 42,
  shebaMasked: 'IR62 **** 4567',
  paidAt: '2026-11-12T10:00:00Z',
};

describe('no local calculation', () => {
  it('stat cards use the server values and comparison texts as-is', () => {
    const cards = statCards(report);
    expect(cards.map((c) => c.value)).toEqual(['۱٬۰۰۰ تومان', '۳', '۹۹۹ تومان', '۲۲ دقیقه']);
    expect(cards[0].sub).toBe('۱۲٪ بیشتر از دیروز');
    expect(cards[2].sub).toBeUndefined();
  });

  it('settlement rows show the server amounts and the stored rate', () => {
    const rows = settlementRows(settlement);
    expect(rows.find((r) => r.label === `طلب شما از ${BRAND.name}`)?.value).toBe('۴۲ تومان');
    expect(rows.find((r) => r.label === 'جمع کل سفارش‌ها (با ارسال)')?.value).toBe('۲٬۰۰۰ تومان');
    expect(rows.find((r) => r.label === `هزینه‌ی پیک ${BRAND.name}`)?.value).toBe('− ۳ تومان');
    expect(rows.find((r) => r.label === 'نقدی که رستوران گرفته')?.value).toBe('− ۴ تومان');
    expect(rows.find((r) => r.label === 'اصلاح بازگشت وجه')?.value).toBe('− ۵ تومان');
    expect(rows.find((r) => r.label.startsWith('بدهی دوره‌های قبل'))?.value).toBe('− ۶ تومان');
    expect(rows.find((r) => r.label.startsWith(`کمیسیون ${BRAND.name}`))).toEqual({
      label: `کمیسیون ${BRAND.name} (۱۲٫۵٪)`,
      value: '− ۷ تومان',
    });
    expect(rows.find((r) => r.label === 'شبای مقصد')?.value).toBe('⁦IR۶۲ **** ۴۵۶۷⁩');
    expect(rows.find((r) => r.label === 'تاریخ واریز')?.value).toMatch(/آبان/);
    expect(settlementRow({ ...settlement, status: 'open', title: 'Open settlement' }).title).toBe(
      'دوره‌ی جاری',
    );
    expect(settlementRow(settlement)).toMatchObject({ title: 'هفته‌ی ۴ آبان', meta: '۴۲ تومان', dot: false });
  });

  it('a negative net shows as debt, carried to the next period', () => {
    const debt = { ...settlement, net: -80, netKind: 'debt' as const, debtCarriedOut: 80, netPayable: 0 };
    const rows = settlementRows(debt);
    expect(rows.find((r) => r.label === `بدهی شما به ${BRAND.name}`)?.value).toBe('۸۰ تومان');
    expect(rows.find((r) => r.label === 'بدهی منتقل‌شده به دوره‌ی بعد')?.value).toBe('۸۰ تومان');
    expect(settlementRow(debt).sub).toMatch(new RegExp(`^بدهی به ${BRAND.name} · `));
    expect(settlementRow(debt).meta).toBe('۸۰ تومان');
  });

  it('unpaid settlements have a dot and their status text', () => {
    expect(settlementRow({ ...settlement, status: 'open' })).toMatchObject({
      sub: 'دوره‌ی جاری · هنوز بسته نشده · کمیسیون ۱۲٫۵٪',
      dot: true,
    });
    expect(settlementRow({ ...settlement, status: 'pending' }).sub).toBe('در انتظار واریز · کمیسیون ۱۲٫۵٪');
  });

  // KAN-168: the list shows the rate stored in each settlement; sample numbers say so.
  it('list rows show the stored commission rate', () => {
    expect(settlementRow(settlement).sub).toMatch(/^واریز شد · .*آبان.* · کمیسیون ۱۲٫۵٪$/);
    expect(settlementRow({ ...settlement, status: 'pending', commissionPercent: undefined }).sub).toBe(
      'در انتظار واریز',
    );
  });

  it('chart and best sellers are mapped, the last bar highlighted', () => {
    expect(chartBars(report)).toEqual([
      { label: '۱۱', value: 2, valueText: '۲', on: false },
      { label: '۱۲', value: 5, valueText: '۵', on: true },
    ]);
    expect(topFoodRows(report)).toEqual([{ label: '۱. کوبیده', value: '۹ پرس' }]);
  });
});
