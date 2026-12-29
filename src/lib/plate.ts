import { normalizeDigits, toFaDigits } from './format';

/**
 * Iranian motorcycle plate (owner decision 22, D-260): 3 + 5 digits, sent without separators. The car form
 * (2 digits, a letter, 5 digits) is not asked for: couriers register with a motorcycle.
 */
export const PLATE_MSG = 'پلاک موتور ۸ رقم است: ۳ رقم بالا و ۵ رقم پایین';
export const normalizePlate = (v: string) => normalizeDigits(v).replace(/[\s\u200c-]/g, '');
export const isValidPlate = (v: string) => /^\d{8}$/.test(normalizePlate(v));
/** «۱۲۳ ۴۵۶۷۸»; any other stored form is shown as it is. */
export const formatPlate = (v: string) =>
  toFaDigits(isValidPlate(v) ? normalizePlate(v).replace(/^(\d{3})/, '$1 ') : v);
