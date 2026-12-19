import { z } from 'zod';

/** Reject reason of a registration request (KAN-225): required, sent to the applicant; mirrors the contract. */
z.config({ jitless: true });
export const REJECT_MIN = 5;
export const REJECT_MAX = 500;
export const REJECT_MSG = `دلیل رد را دست‌کم با ${REJECT_MIN.toLocaleString('fa-IR')} نویسه بنویسید.`;

export const rejectReasonSchema = z
  .string()
  .transform((s) => s.trim())
  .pipe(
    z
      .string()
      .min(REJECT_MIN, REJECT_MSG)
      .max(REJECT_MAX, `دلیل رد حداکثر ${REJECT_MAX.toLocaleString('fa-IR')} نویسه است.`),
  );
