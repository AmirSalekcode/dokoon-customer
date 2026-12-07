import { normalizeDigits } from './format';

/** Referral codes follow the contract (`PATCH /me` referralCode): DOKOON- + letters/digits. */
export const REFERRAL = /^DOKOON-[A-Z0-9]+$/;
const PREFIX = 'DOKOON-';

/**
 * What the user typed → the code sent to the server: Latin digits, upper case, and the DOKOON- prefix
 * added when it was left out (owner decision 2026-12-07, D-193). Empty stays empty.
 */
export function normalizeReferral(input: string): string {
  const code = normalizeDigits(input).trim().toUpperCase();
  if (!code) return '';
  return code.startsWith(PREFIX) ? code : PREFIX + code;
}
