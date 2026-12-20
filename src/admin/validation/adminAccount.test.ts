import { describe, expect, it } from 'vitest';
import { CITY_MSG, EMAIL_MSG, MOBILE_MSG, NAME_MSG, parseAdmin, type AdminForm } from './adminAccount';

const base = (): AdminForm => ({
  name: 'علی رضایی',
  mobile: '09121234567',
  email: 'Ali@Dokoon.app',
  role: 'city',
  cityId: 'shahreza',
});
const errs = (f: AdminForm) => {
  const r = parseAdmin(f);
  return r.ok ? {} : r.errors;
};

describe('new admin validation (KAN-236)', () => {
  it('normalizes digits and email, keeps the city for a city admin', () => {
    const r = parseAdmin({ ...base(), mobile: '۰۹۱۲ ۱۲۳-۴۵۶۷' });
    expect(r.ok && r.data).toEqual({
      name: 'علی رضایی',
      mobile: '09121234567',
      email: 'ali@dokoon.app',
      role: 'city',
      cityId: 'shahreza',
    });
  });
  it('a city admin needs a city; a super admin sends none', () => {
    expect(errs({ ...base(), cityId: '' }).cityId).toBe(CITY_MSG);
    const r = parseAdmin({ ...base(), role: 'super', cityId: 'shahreza' });
    expect(r.ok && r.data).not.toHaveProperty('cityId');
  });
  it.each(['0912123456', '08121234567', '091212345678', 'abc', ''])('mobile %s is rejected', (mobile) =>
    expect(errs({ ...base(), mobile }).mobile).toBe(MOBILE_MSG),
  );
  it.each(['a@b', 'a b@c.ir', '@c.ir', '', `${'a'.repeat(250)}@d.ir`])('email %s is rejected', (email) =>
    expect(errs({ ...base(), email }).email).toBe(EMAIL_MSG),
  );
  it('name length 2..60', () => {
    expect(errs({ ...base(), name: 'ا' }).name).toBe(NAME_MSG);
    expect(errs({ ...base(), name: 'ا'.repeat(61) }).name).toBe(NAME_MSG);
  });
});
