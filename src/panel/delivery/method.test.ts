import { describe, expect, it } from 'vitest';
import { cashSub, deliveryBody, deliveryFormErrors, kmDisplay, parseKm, PROVIDER_CARDS } from './method';
import { BRAND } from '@/brand';

// KAN-261: «روش ارسال» rules shared by the delivery settings and the registration step.
const LIMITS = { maxFee: 100_000, maxRadiusKm: 10 };

describe('deliveryFormErrors', () => {
  it('no provider → asks to choose', () => {
    expect(deliveryFormErrors({ provider: null, fee: '', km: '' }, LIMITS)).toEqual({
      deliveryProvider: 'روش ارسال را انتخاب کنید',
    });
  });

  it('Dokoon courier needs no fee or radius', () => {
    expect(deliveryFormErrors({ provider: 'LOGHMECHI', fee: '', km: '' }, LIMITS)).toEqual({});
  });

  it('own courier needs fee and radius', () => {
    expect(deliveryFormErrors({ provider: 'RESTAURANT', fee: '', km: '' }, LIMITS)).toEqual({
      ownCourierFee: 'هزینه‌ی ارسال را بنویسید',
      ownCourierRadiusKm: 'شعاع ارسال را بنویسید',
    });
    expect(deliveryFormErrors({ provider: 'RESTAURANT', fee: '0', km: '0' }, LIMITS)).toEqual({
      ownCourierRadiusKm: 'شعاع ارسال را بنویسید',
    });
  });

  it('bounds come from the server limits', () => {
    expect(deliveryFormErrors({ provider: 'RESTAURANT', fee: '100001', km: '11' }, LIMITS)).toEqual({
      ownCourierFee: 'حداکثر ۱۰۰٬۰۰۰ تومان',
      ownCourierRadiusKm: 'حداکثر ۱۰ کیلومتر',
    });
    expect(deliveryFormErrors({ provider: 'RESTAURANT', fee: '100000', km: '10' }, LIMITS)).toEqual({});
  });

  it('without limits only the server checks the upper bound', () => {
    expect(deliveryFormErrors({ provider: 'RESTAURANT', fee: '9999999', km: '99' }, null)).toEqual({});
  });
});

describe('deliveryBody', () => {
  it('sends fee and radius only for the own courier', () => {
    expect(deliveryBody({ provider: 'RESTAURANT', fee: '25000', km: '4' })).toEqual({
      deliveryProvider: 'RESTAURANT',
      ownCourierFee: 25000,
      ownCourierRadiusKm: 4,
    });
    expect(deliveryBody({ provider: 'LOGHMECHI', fee: '25000', km: '4' })).toEqual({
      deliveryProvider: 'LOGHMECHI',
      ownCourierFee: null,
      ownCourierRadiusKm: null,
    });
  });
});

describe('texts', () => {
  it('two cards with the work-order texts', () => {
    expect(PROVIDER_CARDS).toEqual([
      {
        value: 'RESTAURANT',
        title: 'پیک رستوران',
        sub: 'ارسال با پیک خودتان؛ هزینه و محدوده را شما تعیین می‌کنید.',
        icon: expect.any(String),
      },
      {
        value: 'LOGHMECHI',
        title: `پیک ${BRAND.name}`,
        sub: `پیک ${BRAND.name} سفارش را از رستوران تحویل می‌گیرد.`,
        icon: expect.any(String),
      },
    ]);
  });

  it('cash text depends on the method', () => {
    expect(cashSub('RESTAURANT')).toMatch(/پیک خودتان/);
    expect(cashSub('LOGHMECHI')).toMatch(new RegExp(`پیک ${BRAND.name}`));
    expect(cashSub(null)).toMatch(/مراجعهٔ حضوری/);
    expect(new Set([cashSub('RESTAURANT'), cashSub('LOGHMECHI'), cashSub(null)]).size).toBe(3);
  });
});

describe('radius input', () => {
  it('accepts Persian digits and one decimal place', () => {
    expect(parseKm('۲٫۵')).toBe('2.5');
    expect(parseKm('2.55')).toBe('2.5');
    expect(parseKm('12/5')).toBe('12.5');
    expect(parseKm('۱۲۳۴')).toBe('123');
    expect(parseKm('a4')).toBe('4');
    expect(parseKm('3.')).toBe('3.');
    expect(kmDisplay('2.5')).toBe('۲٫۵');
  });

  it('a decimal radius is valid and sent as a number', () => {
    expect(deliveryFormErrors({ provider: 'RESTAURANT', fee: '0', km: '2.5' }, LIMITS)).toEqual({});
    expect(deliveryBody({ provider: 'RESTAURANT', fee: '0', km: '2.5' }).ownCourierRadiusKm).toBe(2.5);
  });
});
