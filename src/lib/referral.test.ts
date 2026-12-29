import { describe, expect, it } from 'vitest';
import { normalizeReferral, REFERRAL } from './referral';

describe('normalizeReferral', () => {
  it('keeps an empty value empty', () => {
    expect(normalizeReferral('  ')).toBe('');
  });
  it('upper-cases and drops an old prefix', () => {
    expect(normalizeReferral(' ab12cd34 ')).toBe('AB12CD34');
    expect(normalizeReferral('dokoon-ab12cd34')).toBe('AB12CD34');
  });
  it('turns Persian and Arabic digits into Latin ones', () => {
    expect(normalizeReferral('ab۱۲٣۴')).toBe('AB1234');
  });
  it('the result matches the backend rule: 6–12 letters and digits', () => {
    expect(REFERRAL.test(normalizeReferral('ab12cd34'))).toBe(true);
    expect(REFERRAL.test(normalizeReferral('ab 12cd'))).toBe(false);
    expect(REFERRAL.test(normalizeReferral('ab12'))).toBe(false);
  });
});
