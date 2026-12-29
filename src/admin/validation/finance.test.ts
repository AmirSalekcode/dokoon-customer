import { describe, expect, it } from 'vitest';
import { formFrom, parseFinanceForm, type FinanceForm } from './finance';

const ok: FinanceForm = {
  rate: '12',
  courierRate: '12',
  debtCap: '3000000',
  warn: '80',
  ownMaxFee: '60000',
  ownMaxRadiusKm: '6',
  tiers: [
    { upToKm: '2', fee: '30000' },
    { upToKm: '', fee: '50000' },
  ],
};

describe('finance form bounds', () => {
  it('parses a valid form and Persian digits', () => {
    const r = parseFinanceForm({ ...ok, rate: '۱۲٫۵', debtCap: '', ownMaxFee: '', ownMaxRadiusKm: '' });
    expect(r).toMatchObject({
      ok: true,
      data: { defaultCommissionRate: 12.5, defaultDebtCap: null, ownCourierLimits: null },
    });
  });
  it.each(['', '-1', '100.1', '101', '12.55', 'abc'])('rejects commission %s', (rate) => {
    expect(parseFinanceForm({ ...ok, rate })).toMatchObject({
      ok: false,
      errors: { rate: expect.any(String) },
    });
  });
  it.each(['0', '101', '1.5', ''])('rejects warning percent %s', (warn) => {
    expect(parseFinanceForm({ ...ok, warn })).toMatchObject({
      ok: false,
      errors: { warn: expect.any(String) },
    });
  });
  it('own-courier limits are both or none', () => {
    expect(parseFinanceForm({ ...ok, ownMaxRadiusKm: '' })).toMatchObject({
      ok: false,
      errors: { own: expect.any(String) },
    });
    expect(parseFinanceForm({ ...ok, ownMaxRadiusKm: '0' })).toMatchObject({ ok: false });
  });
  it('tiers ascend and only the last may be open', () => {
    const bad = (tiers: FinanceForm['tiers']) => parseFinanceForm({ ...ok, tiers });
    expect(
      bad([
        { upToKm: '3', fee: '1' },
        { upToKm: '2', fee: '1' },
        { upToKm: '', fee: '1' },
      ]),
    ).toMatchObject({ ok: false });
    expect(
      bad([
        { upToKm: '', fee: '1' },
        { upToKm: '5', fee: '1' },
      ]),
    ).toMatchObject({ ok: false });
    expect(bad([{ upToKm: '2', fee: '1' }])).toMatchObject({ ok: false });
    expect(
      bad([
        { upToKm: '2', fee: '1.5' },
        { upToKm: '', fee: '1' },
      ]),
    ).toMatchObject({ ok: false });
  });
  it('round-trips the server values unchanged', () => {
    const r = parseFinanceForm(
      formFrom({
        defaultCommissionRate: 12,
        defaultDebtCap: null,
        debtWarnPercent: 80,
        ownCourierLimits: null,
        courierFeeTiers: [],
      }),
    );
    expect(r).toMatchObject({
      ok: true,
      data: { defaultCommissionRate: 12, defaultDebtCap: null, courierFeeTiers: [] },
    });
  });
});
