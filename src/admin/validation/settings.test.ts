import { describe, expect, it } from 'vitest';
import {
  LIMIT_MSG,
  PAUSE_MSG,
  parseDispatch,
  parseFaultPercent,
  parseGeneral,
  parseLimits,
  parsePause,
  SHEBA_MSG,
  VERSION_MSG,
  type GeneralForm,
} from './settings';
import { BRAND } from '@/brand';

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
  brand: BRAND.name,
  minVersion: '۱٫۰٫۰',
  terms: 'قوانین',
  privacy: 'حریم',
  partnerTerms: 'قوانین همکاری',
  settlementHolder: `شرکت ${BRAND.name}`,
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

const wave = (radiusKm: string, seconds: string) => ({ radiusKm, seconds });
const disp = (o: Partial<Parameters<typeof parseDispatch>[0]> = {}) => ({
  leadMinutes: '4',
  waves: [wave('3', '60'), wave('6', '60'), wave('', '60')],
  repeatSeconds: '60',
  ...o,
});
describe('courier search settings (D-245)', () => {
  it('accepts the initial server values; an empty radius is the whole city; Persian digits', () => {
    const r = parseDispatch(disp({ leadMinutes: '۴', waves: [wave('۳', '۶۰'), wave('', '۶۰')] }));
    expect(r.ok && r.data).toEqual({
      leadMinutes: 4,
      waves: [
        { radiusKm: 3, seconds: 60 },
        { radiusKm: null, seconds: 60 },
      ],
      repeatSeconds: 60,
    });
  });
  it.each([
    [{ leadMinutes: '31' }, 'leadMinutes'],
    [{ leadMinutes: '' }, 'leadMinutes'],
    [{ repeatSeconds: '14' }, 'repeatSeconds'],
    [{ repeatSeconds: '601' }, 'repeatSeconds'],
    [{ waves: [wave('0', '60')] }, 'wave-0-radius'],
    [{ waves: [wave('101', '60')] }, 'wave-0-radius'],
    [{ waves: [wave('3', '5')] }, 'wave-0-seconds'],
    [{ waves: [] }, 'waves'],
    [{ waves: Array.from({ length: 6 }, () => wave('3', '60')) }, 'waves'],
  ])('%j is refused at %s', (o, key) => {
    const r = parseDispatch(disp(o));
    expect(!r.ok && r.errors[key]).toBeTruthy();
  });
});

describe('fault-cancel fee (D-251)', () => {
  it('empty = null (commission rate), 0..100 allowed, the rest refused', () => {
    expect(parseFaultPercent('')).toEqual({ ok: true, data: null });
    expect(parseFaultPercent('۱۲٫۵')).toEqual({ ok: true, data: 12.5 });
    expect(parseFaultPercent('100').ok).toBe(true);
    for (const v of ['101', '-1', 'x', '5.555']) expect(parseFaultPercent(v).ok).toBe(false);
  });
});
