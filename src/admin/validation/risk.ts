import { z } from 'zod';

/**
 * The confirm part of every high-risk command (KAN-213, contract `RiskConfirm`): a written reason and the
 * admin's password again. The same limits are in contract/dokoon-admin-openapi.yaml (contract.test.ts).
 */
z.config({ jitless: true });

export const REASON_MIN = 10;
export const REASON_MAX = 500;
export const REASON_MSG = `دلیل را دست‌کم با ${REASON_MIN.toLocaleString('fa-IR')} نویسه بنویسید.`;
export const PASSWORD_MSG = 'برای تأیید، رمز عبور خود را وارد کنید.';

export const riskConfirmSchema = z.object({
  reason: z
    .string()
    .transform((s) => s.trim())
    .pipe(
      z
        .string()
        .min(REASON_MIN, REASON_MSG)
        .max(REASON_MAX, `دلیل حداکثر ${REASON_MAX.toLocaleString('fa-IR')} نویسه است.`),
    ),
  password: z.string().min(1, PASSWORD_MSG).max(128, PASSWORD_MSG),
});
export type RiskConfirm = z.output<typeof riskConfirmSchema>;
