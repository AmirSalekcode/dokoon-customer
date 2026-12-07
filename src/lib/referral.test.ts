import { describe, expect, it } from 'vitest';
import { normalizeReferral, REFERRAL } from './referral';

// Contract format DOKOON-XXXX (owner decision 2026-12-07): a code typed without the prefix is completed.
describe('normalizeReferral', () => {
  it('keeps an empty value empty', () => {
    expect(normalizeReferral('  ')).toBe('');
  });
  it('upper-cases and adds the DOKOON- prefix when it is missing', () => {
    expect(normalizeReferral(' ab12cd34 ')).toBe('DOKOON-AB12CD34');
    expect(normalizeReferral('dokoon-amir')).toBe('DOKOON-AMIR');
  });
  it('turns Persian and Arabic digits into Latin ones', () => {
    expect(normalizeReferral('ab۱۲٣')).toBe('DOKOON-AB123');
  });
  it('the result matches the contract pattern only for letters and digits', () => {
    expect(REFERRAL.test(normalizeReferral('ab12cd34'))).toBe(true);
    expect(REFERRAL.test(normalizeReferral('ab 12'))).toBe(false);
  });
});
