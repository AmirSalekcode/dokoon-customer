import { describe, expect, it } from 'vitest';
import {
  attachmentHint,
  checkPhoto,
  hoursRows,
  nextOpenText,
  phoneMode,
  safeImageUrl,
  TICKET_STATUS_LABEL,
  urgentCallOpen,
  cancelReason,
} from './support';

const RULES = { maxCount: 3, maxBytes: 5 * 1024 * 1024, types: ['image/jpeg', 'image/png', 'image/webp'] };
const file = (type: string, bytes: number) => new File([new Uint8Array(bytes)], 'p', { type });

describe('support logic (KAN-267, D-212, D-220, D-222)', () => {
  it('status labels are the three contract statuses', () => {
    expect(TICKET_STATUS_LABEL).toEqual({
      SUBMITTED: 'ثبت شد',
      IN_REVIEW: 'در حال بررسی',
      ANSWERED: 'پاسخ داده شد',
    });
  });

  it('hours: identical days collapse to «همه‌روزه»; otherwise grouped runs; null → no rows', () => {
    const all = Array.from({ length: 7 }, (_, day) => ({ day, ranges: [{ from: '09:00', to: '23:00' }] }));
    expect(hoursRows({ days: all, timezone: 'Asia/Tehran' })).toEqual([
      { days: 'همه‌روزه', time: '۰۹:۰۰ تا ۲۳:۰۰' },
    ]);
    const mixed = [
      ...all.slice(0, 6),
      {
        day: 6,
        ranges: [
          { from: '10:00', to: '14:00' },
          { from: '17:00', to: '22:00' },
        ],
      },
    ];
    expect(hoursRows({ days: mixed, timezone: 'Asia/Tehran' })).toEqual([
      { days: 'شنبه تا پنجشنبه', time: '۰۹:۰۰ تا ۲۳:۰۰' },
      { days: 'جمعه', time: '۱۰:۰۰ تا ۱۴:۰۰، ۱۷:۰۰ تا ۲۲:۰۰' },
    ]);
    // A day missing from the list is closed.
    expect(hoursRows({ days: all.slice(0, 5), timezone: 'Asia/Tehran' })).toEqual([
      { days: 'شنبه تا چهارشنبه', time: '۰۹:۰۰ تا ۲۳:۰۰' },
      { days: 'پنجشنبه تا جمعه', time: 'تعطیل' },
    ]);
    expect(hoursRows(null)).toEqual([]);
  });

  it('next opening: weekday + Tehran wall-clock time in Persian digits', () => {
    // 2026-12-19 is a Saturday; 05:30Z = 09:00 Tehran.
    expect(nextOpenText('2026-12-19T05:30:00.000Z', 'Asia/Tehran')).toBe('شنبه ساعت ۰۹:۰۰');
    expect(nextOpenText(null)).toBe('');
    expect(nextOpenText('not a date')).toBe('');
  });

  it('urgent call stays until the server time only', () => {
    const now = Date.parse('2026-12-18T10:00:00Z');
    expect(urgentCallOpen('2026-12-18T10:05:00Z', now)).toBe(true);
    expect(urgentCallOpen('2026-12-18T09:59:59Z', now)).toBe(false);
    expect(urgentCallOpen(null, now)).toBe(false);
    expect(urgentCallOpen('garbage', now)).toBe(false);
  });

  it('photos follow the server rules: type, size and count', () => {
    expect(checkPhoto(file('image/png', 10), RULES, 0)).toBeNull();
    expect(checkPhoto(file('image/gif', 10), RULES, 0)).toBe('فقط عکس JPG، PNG یا WebP قابل ارسال است');
    expect(checkPhoto(file('image/jpeg', RULES.maxBytes + 1), RULES, 0)).toBe(
      'حجم هر عکس باید حداکثر ۵ مگابایت باشد',
    );
    expect(checkPhoto(file('image/jpeg', 10), RULES, 3)).toBe('حداکثر ۳ عکس می‌توانید بفرستید');
    // Other server values are used as sent (no client default).
    expect(checkPhoto(file('image/jpeg', 3 * 1024 * 1024), { ...RULES, maxBytes: 2 * 1024 * 1024 }, 0)).toBe(
      'حجم هر عکس باید حداکثر ۲ مگابایت باشد',
    );
    expect(attachmentHint(RULES)).toBe('تا ۳ عکس، هر کدام حداکثر ۵ مگابایت؛ فرمت JPG، PNG یا WebP');
  });

  it('image URLs: only http(s) and blob are rendered', () => {
    expect(safeImageUrl('https://cdn.example/a.jpg')).toBe('https://cdn.example/a.jpg');
    expect(safeImageUrl('blob:http://localhost/x')).toBe('blob:http://localhost/x');
    expect(safeImageUrl('javascript:alert(1)')).toBeNull();
    expect(safeImageUrl('data:text/html,<script>')).toBeNull();
    expect(safeImageUrl('')).toBeNull();
  });

  it('phone mode: coarse pointer → tel, fine pointer (desktop) → copy', () => {
    const mm = (coarse: boolean) => ((q: string) => ({ matches: q.includes('coarse') && coarse })) as never;
    expect(phoneMode(mm(true))).toBe('tel');
    expect(phoneMode(mm(false))).toBe('copy');
    expect(phoneMode(undefined)).toBe('tel');
  });
});

describe('cancel request reason (D-267, D-269)', () => {
  it('uses the server reason, falls back to «سایر» when the admin disabled it, else none', () => {
    const [cancel, other, late] = ['cancel_request', 'other', 'late'].map((code) => ({ code }));
    expect(cancelReason([late, other, cancel])).toBe('cancel_request');
    expect(cancelReason([late, other])).toBe('other');
    expect(cancelReason([late])).toBe('');
  });
});
