import { describe, expect, it } from 'vitest';
import { validateApply } from './apply';

// KAN-142 (S3.5): the application form's rules (name 2–60, phone ^09\d{9}$ after digit normalisation).
const restaurant = {
  business: 'کباب‌سرا',
  name: 'علی رضایی',
  address: 'شهرضا، خیابان امام',
  phone: '09121234567',
  cityId: 'c1',
};
const courier = { name: 'رضا', vehicle: 'موتورسیکلت', area: 'مرکز شهر', phone: '09121234567', cityId: 'c1' };

const errorsOf = (kind: 'restaurant' | 'courier', values: Record<string, string>) => {
  const result = validateApply(kind, values);
  return result.ok ? {} : result.errors;
};

describe('validateApply', () => {
  it('builds the request body of the contract', () => {
    expect(validateApply('restaurant', restaurant)).toEqual({
      ok: true,
      body: {
        kind: 'restaurant',
        name: 'علی رضایی',
        phone: '09121234567',
        cityId: 'c1',
        extra: { business: 'کباب‌سرا', address: 'شهرضا، خیابان امام' },
      },
    });
    const result = validateApply('courier', courier);
    expect(result.ok && result.body.extra).toEqual({ vehicle: 'موتورسیکلت', area: 'مرکز شهر' });
  });

  it.each(['۰۹۱۲۱۲۳۴۵۶۷', '٠٩١٢١٢٣٤٥٦٧', '0912 123-4567'])('accepts the phone %s', (phone) => {
    const result = validateApply('courier', { ...courier, phone });
    expect(result.ok && result.body.phone).toBe('09121234567');
  });

  it.each(['0912123456', '091212345678', '08121234567', '+989121234567', 'abc'])(
    'rejects the phone %s',
    (phone) => {
      expect(Object.keys(errorsOf('courier', { ...courier, phone }))).toEqual(['phone']);
    },
  );

  it('checks the name length at both ends, after trimming', () => {
    expect(errorsOf('courier', { ...courier, name: ' ع ' }).name).toBeTruthy();
    expect(errorsOf('courier', { ...courier, name: 'عل' })).toEqual({});
    expect(errorsOf('courier', { ...courier, name: 'ع'.repeat(60) })).toEqual({});
    expect(errorsOf('courier', { ...courier, name: 'ع'.repeat(61) }).name).toBeTruthy();
  });

  it('requires the city, a listed vehicle and an address', () => {
    expect(errorsOf('courier', { ...courier, cityId: '' }).cityId).toBeTruthy();
    expect(errorsOf('courier', { ...courier, vehicle: 'قایق' }).vehicle).toBeTruthy();
    expect(errorsOf('restaurant', { ...restaurant, address: '' }).address).toBeTruthy();
  });

  it('keeps markup as plain text', () => {
    const result = validateApply('courier', { ...courier, name: '<script>x</script>' });
    expect(result.ok && result.body.name).toBe('<script>x</script>');
  });
});
