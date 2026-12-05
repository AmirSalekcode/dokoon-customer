import { describe, expect, it } from 'vitest';
import { PHOTO_MAX_BYTES } from '@/features/orderForms';
import { photoError, validateCancel, validateReport } from './report';

// KAN-155 (S7.1): the report form's rules and the photo limits (jpeg/png/webp, ≤ 5 MB, ≤ 3 photos).
const file = (type: string, size: number) => ({ type, size });

describe('validateReport', () => {
  it('builds the request body of the contract', () => {
    expect(validateReport({ typeId: 'late', text: '  دیر رسید  ', photoIds: ['u1'] })).toEqual({
      ok: true,
      body: { typeId: 'late', text: 'دیر رسید', photoUploadIds: ['u1'] },
    });
    expect(validateReport({ typeId: 'late', text: 'دیر رسید', photoIds: [] })).toEqual({
      ok: true,
      body: { typeId: 'late', text: 'دیر رسید' },
    });
  });

  it('needs a known type', () => {
    const r = validateReport({ typeId: 'hack', text: 'دیر رسید', photoIds: [] });
    expect(r.ok ? null : r.errors.typeId).toBe('نوع مشکل را انتخاب کنید');
  });

  it.each(['', '  ', 'ab', 'x'.repeat(501)])('rejects the text «%s»', (text) => {
    const r = validateReport({ typeId: 'late', text, photoIds: [] });
    expect(r.ok ? null : r.errors.text).toBe('توضیح را بنویسید (۳ تا ۵۰۰ نویسه)');
  });

  it('allows at most three photos', () => {
    const r = validateReport({ typeId: 'late', text: 'دیر رسید', photoIds: ['1', '2', '3', '4'] });
    expect(r.ok ? null : r.errors.photos).toBe('حداکثر ۳ عکس');
  });
});

describe('validateCancel', () => {
  it('needs a reason; «other» needs a text', () => {
    expect(validateCancel({ reasonId: '', text: '' }).ok).toBe(false);
    expect(validateCancel({ reasonId: 'other', text: 'ا' }).ok).toBe(false);
    expect(validateCancel({ reasonId: 'other', text: ' عوض شد ' })).toEqual({
      ok: true,
      body: { reasonId: 'other', text: 'عوض شد' },
    });
    expect(validateCancel({ reasonId: 'mistake', text: '' })).toEqual({
      ok: true,
      body: { reasonId: 'mistake' },
    });
  });
});

describe('photoError', () => {
  it.each(['image/jpeg', 'image/png', 'image/webp'])('accepts %s', (type) => {
    expect(photoError(file(type, 1000))).toBeNull();
  });
  it.each(['image/gif', 'image/svg+xml', 'application/pdf', 'text/html', ''])('rejects %s', (type) => {
    expect(photoError(file(type, 1000))).toBe('فقط عکس jpeg، png یا webp قابل ارسال است.');
  });
  it('rejects a file over 5 MB', () => {
    expect(photoError(file('image/png', PHOTO_MAX_BYTES + 1))).toBe('حجم عکس باید کمتر از ۵ مگابایت باشد');
    expect(photoError(file('image/png', PHOTO_MAX_BYTES))).toBeNull();
  });
});
