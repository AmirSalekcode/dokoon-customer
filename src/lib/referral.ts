import { normalizeDigits } from './format';

/** Invite codes as the backend issues and checks them (`PATCH /me` referralCode): 6–12 letters/digits (D-261). */
export const REFERRAL = /^[A-Z0-9]{6,12}$/;

/**
 * What the user typed → the code sent to the server: Latin digits, upper case, and without an old
 * «NAME-» prefix (codes used to be shared with one). Empty stays empty.
 */
export function normalizeReferral(input: string): string {
  return normalizeDigits(input)
    .trim()
    .toUpperCase()
    .replace(/^[A-Z]+-/, '');
}
