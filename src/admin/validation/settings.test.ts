import { describe, expect, it } from 'vitest';
import {
  LIMIT_MSG,
  PAUSE_MSG,
  parseGeneral,
  parseLimits,
  parsePause,
  SHEBA_MSG,
  VERSION_MSG,
  type GeneralForm,
} from './settings';

const lim = (o: Partial<Record<string, string>> = {}) => ({
  paymentUnknownMin: '5',
  restaurantMin: '3',
  courierMin: '5',
  customerMin: '10',
  ...o,
});
describe('stuck limits (KAN-237)', () => {
  it('accepts the bounds 1 and 240 and Persian digits', () => {
    const r = parseLimits(lim({ restaurantMin: '۱', courierMin: '240', customerMin: '۲۴۰' }));
    expect(r.ok && r.data).toMatchObject({ restaurantMin: 1, courierMin: 240, customerMin: 240 });
  });
  it.each(['0', '241', '-1', '1.5', 'x', ''])('%s is refused', (v) => {
    const r = parseLimits(lim({ courierMin: v }));
    expect(!r.ok && r.errors.courierMin).toBe(LIMIT_MSG);
  });
});

const gen = (): GeneralForm => ({
  brand: 'دکون',
  minVersion: '۱٫۰٫۰',
  terms: 'قوانین',
  privacy: 'حریم',
  settlementHolder: 'شرکت دکون',
  settlementSheba: '',
});
describe('general settings (KAN-237)', () => {
  it('normalizes the version and omits an empty Sheba (keep the saved one)', () => {
    const r = parseGeneral(gen());
    expect(r.ok && r.data.minVersion).toBe('1.0.0');
    expect(r.ok && r.data).not.toHaveProperty('settlementSheba');
  });
  it('checks Sheba, version, brand', () => {
    const r1 = parseGeneral({ ...gen(), settlementSheba: 'IR12' });
    expect(!r1.ok && r1.errors.settlementSheba).toBe(SHEBA_MSG);
    const ok = parseGeneral({ ...gen(), settlementSheba: 'ir ۷۶۰۱۷۰۰۰۰۰۰۰۱۰۰۰۹۹۸۸۷۷۶۶' });
    expect(ok.ok && ok.data.settlementSheba).toBe('IR760170000000100099887766');
    const r2 = parseGeneral({ ...gen(), minVersion: '1.0' });
    expect(!r2.ok && r2.errors.minVersion).toBe(VERSION_MSG);
    expect(parseGeneral({ ...gen(), brand: ' ' }).ok).toBe(false);
  });
});
describe('order pause (KAN-237)', () => {
  it('a message is required only when pausing', () => {
    expect(parsePause(true, 'کم')).toEqual({ ok: false, error: PAUSE_MSG });
    expect(parsePause(false, '').ok).toBe(true);
    expect(parsePause(true, 'ا'.repeat(201)).ok).toBe(false);
    expect(parsePause(true, 'به‌زودی برمی‌گردیم').ok).toBe(true);
  });
});
