import { normalizeDigits } from '@/lib/format';

/** Gateway form (KAN-230, contract `GatewayInput` / `GatewayEdit`); the server validates again. */
export interface GatewayForm {
  name: string;
  provider: string;
  merchantId: string;
  secret: string;
  fee: string;
}
export type GatewayErrors = Partial<Record<keyof GatewayForm, string>>;

export const NAME_MSG = 'نام نمایشی را بین ۲ تا ۴۰ نویسه بنویسید.';
export const MERCHANT_MSG = 'شناسه‌ی پذیرنده را با حروف انگلیسی، عدد و خط تیره (۶ تا ۶۴ نویسه) وارد کنید.';
export const SECRET_MSG = 'کلید خصوصی را بین ۸ تا ۲۰۰ نویسه وارد کنید.';
export const FEE_MSG = 'کارمزد را بین ۰ تا ۱۰ و با حداکثر دو رقم اعشار وارد کنید.';
export const PROVIDER_MSG = 'ارائه‌دهنده را انتخاب کنید.';

export type GatewayValues = {
  name: string;
  provider: string;
  feePercent: number;
  merchantId?: string;
  secret?: string;
};

/**
 * `edit` = the secret and merchant id may stay empty (unchanged); on create both are required.
 * Secrets are trimmed only at the ends and never logged or echoed.
 */
export function parseGateway(
  f: GatewayForm,
  mode: 'create' | 'edit',
): { ok: true; data: GatewayValues } | { ok: false; errors: GatewayErrors } {
  const errors: GatewayErrors = {};
  const name = f.name.trim();
  if (name.length < 2 || name.length > 40) errors.name = NAME_MSG;
  if (!f.provider) errors.provider = PROVIDER_MSG;
  const fee = normalizeDigits(f.fee).replace(/[٫,]/g, '.').trim();
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(fee) || Number(fee) > 10) errors.fee = FEE_MSG;
  const mid = f.merchantId.trim();
  if ((mode === 'create' || mid !== '') && !/^[A-Za-z0-9-]{6,64}$/.test(mid))
    errors.merchantId = MERCHANT_MSG;
  const secret = f.secret.trim();
  if ((mode === 'create' || secret !== '') && (secret.length < 8 || secret.length > 200))
    errors.secret = SECRET_MSG;
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    data: {
      name,
      provider: f.provider,
      feePercent: Number(fee),
      ...(mid ? { merchantId: mid } : {}),
      ...(secret ? { secret } : {}),
    },
  };
}
