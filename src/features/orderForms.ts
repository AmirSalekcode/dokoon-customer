/**
 * Cancel reasons, shared by the customer app and the public site (KAN-155). The contract has `reasonId` but
 * no list endpoint: ids are agreed client-side (contract-notes #8). «گزارش مشکل» is gone: a problem with an
 * order is a support ticket now (D-228).
 */
/** The contract lists the same ids as an enum (KAN-173); `contract.test.ts` keeps them equal. */
export type CancelReasonId = 'mistake' | 'too_slow' | 'change' | 'other';

export const CANCEL_REASONS: { id: CancelReasonId; title: string }[] = [
  { id: 'mistake', title: 'اشتباه سفارش دادم' },
  { id: 'too_slow', title: 'زمان تحویل طولانی است' },
  { id: 'change', title: 'می‌خواهم سفارش را تغییر دهم' },
  { id: 'other', title: 'سایر' },
];
