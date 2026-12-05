import { describe, expect, it } from 'vitest';
import { fieldErrorsOf, validateEditProfile } from './editProfile';

// KAN-158 (S7.4): the profile form (name 2–60, spaces collapsed) and the server's 422 field messages.
describe('validateEditProfile', () => {
  it('collapses spaces and builds the PATCH /me body', () => {
    expect(validateEditProfile({ name: '  امیر   سالک ' })).toEqual({
      ok: true,
      body: { name: 'امیر سالک' },
    });
  });
  it.each(['', ' ', 'ا', 'ا'.repeat(61)])('rejects the name «%s»', (name) => {
    const r = validateEditProfile({ name });
    expect(r.ok ? null : r.errors.name).toBe('نام را کامل بنویسید (۲ تا ۶۰ نویسه)');
  });
});

describe('fieldErrorsOf', () => {
  it('reads `details.fields` and the restaurant-style `fields`', () => {
    expect(
      fieldErrorsOf({ code: 'VALIDATION', message: 'x', details: { fields: { name: 'نام مجاز نیست' } } }),
    ).toEqual({ name: 'نام مجاز نیست' });
    expect(fieldErrorsOf({ code: 'VALIDATION', message: 'x', fields: { name: 'بد' } })).toEqual({
      name: 'بد',
    });
  });
  it('ignores anything that is not a string map', () => {
    expect(fieldErrorsOf(undefined)).toEqual({});
    expect(fieldErrorsOf({ details: { fields: { name: 3, ok: 'خوب' } } })).toEqual({ ok: 'خوب' });
    expect(fieldErrorsOf({ details: 'x' })).toEqual({});
  });
});
