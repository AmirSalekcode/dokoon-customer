import { describe, expect, it } from 'vitest';
import { FINANCE_EXAMPLES, orderFinance } from '@/sharedMocks/finance';
import { toFaDigits } from '@/lib/format';
import type { DebtBalance } from '../api/types';
import { debtView, orderFinanceView } from './finance';
import { BRAND } from '@/brand';

// KAN-266: finance numbers are the server's; the view only formats them (D-209, D-210, D-219).
const money = (n: number) => `${toFaDigits(n.toLocaleString('en-US').replace(/,/g, '٬'))} تومان`;

describe('order finance block', () => {
  it.each(FINANCE_EXAMPLES.map((r) => [r.id, r] as const))('fixture row %s renders exactly', (_id, r) => {
    const v = orderFinanceView(orderFinance(r.id));
    const get = (key: string) => v.rows.find((x) => x.key === key)!.value;
    expect(get('gross')).toBe(money(r.grossTotal));
    expect(get('commission')).toBe(`− ${money(r.commission)}`);
    expect(get('courier')).toBe(r.loghmechiCourierFee ? `− ${money(r.loghmechiCourierFee)}` : money(0));
    expect(get('cash')).toBe(
      r.cashReceivedByRestaurant ? `− ${money(r.cashReceivedByRestaurant)}` : money(0),
    );
    expect(v.due.value).toBe(money(Math.abs(r.restaurantDue)));
    expect(v.due.kind).toBe(r.restaurantDue < 0 ? 'debt' : r.restaurantDue > 0 ? 'due' : 'zero');
  });

  it('a negative due is a debt to Dokoon', () => {
    const v = orderFinanceView(orderFinance('cash-restaurant-courier'));
    expect(v.due).toMatchObject({ kind: 'debt', label: `بدهی شما به ${BRAND.name}`, value: '۶۶٬۰۰۰ تومان' });
  });

  it('shows the stored commission rate and refund adjustments as sent', () => {
    const f = {
      ...orderFinance('pickup'),
      adjustments: [
        {
          kind: 'REFUND_ADJUSTMENT' as const,
          label: 'اصلاح بازگشت وجه',
          amount: -12000,
          at: '2026-12-01T10:00:00Z',
        },
      ],
    };
    const v = orderFinanceView(f);
    expect(v.rows.find((x) => x.key === 'commission')!.label).toBe(`کمیسیون ${BRAND.name} (۱۲٪)`);
    expect(v.adjustments).toEqual([{ label: 'اصلاح بازگشت وجه', value: '− ۱۲٬۰۰۰ تومان' }]);
  });
});

const base: DebtBalance = {
  outstanding: 0,
  cap: 3_000_000,
  warnAt: 2_400_000,
  level: 'ok',
  cashDisabled: false,
};

describe('debt view', () => {
  it('ok: no banner', () => {
    expect(debtView({ ...base, outstanding: 126000 }).banner).toBeNull();
  });
  it('warn at 80 percent', () => {
    const v = debtView({ ...base, outstanding: 2_500_000, level: 'warn' });
    expect(v.banner).toMatchObject({ tone: 'warn' });
    expect(v.banner!.text).toContain('۲٬۴۰۰٬۰۰۰');
  });
  it('capped: cash off and why', () => {
    const v = debtView({
      ...base,
      outstanding: 3_000_000,
      level: 'capped',
      cashDisabled: true,
      cashDisabledReason: 'DEBT_CAP',
    });
    expect(v.banner).toMatchObject({ tone: 'capped' });
    expect(v.banner!.text).toContain('پرداخت نقدی');
    expect(v.canPay).toBe(true);
  });
  it('nothing owed: cannot pay', () => {
    expect(debtView(base).canPay).toBe(false);
  });
  it('lists how the debt was offset', () => {
    const v = debtView({
      ...base,
      outstanding: 5,
      lastOffsets: [{ settlementId: 's2', amount: 100000, at: '2026-12-01T10:00:00Z' }],
    });
    expect(v.offsets[0]).toMatchObject({ settlementId: 's2', amount: '۱۰۰٬۰۰۰ تومان' });
  });
});
