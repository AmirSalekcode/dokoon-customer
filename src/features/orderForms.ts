/**
 * Cancel reasons, report types and report-photo limits, shared by the customer app and the public site
 * (KAN-155). The contract has `reasonId` / `typeId` but no list endpoint: ids are agreed client-side
 * (contract-notes #8).
 */
/** The contract lists the same ids as an enum (KAN-173); `contract.test.ts` keeps them equal. */
export type CancelReasonId = 'mistake' | 'too_slow' | 'change' | 'other';
export type ReportTypeId = 'missing' | 'wrong' | 'late' | 'quality' | 'other';

export const CANCEL_REASONS: { id: CancelReasonId; title: string }[] = [
  { id: 'mistake', title: 'اشتباه سفارش دادم' },
  { id: 'too_slow', title: 'زمان تحویل طولانی است' },
  { id: 'change', title: 'می‌خواهم سفارش را تغییر دهم' },
  { id: 'other', title: 'سایر' },
];

export const REPORT_TYPES: { id: ReportTypeId; title: string }[] = [
  { id: 'missing', title: 'غذا کامل نبود' },
  { id: 'wrong', title: 'غذای اشتباه رسید' },
  { id: 'late', title: 'تأخیر در تحویل' },
  { id: 'quality', title: 'کیفیت غذا مناسب نبود' },
  { id: 'other', title: 'سایر' },
];

/** Upload limits from the contract (`POST /uploads`: jpeg/png/webp, max 5MB). */
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const PHOTO_MAX_COUNT = 3;
