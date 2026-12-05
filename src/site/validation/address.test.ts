import { describe, expect, it } from 'vitest';
import { validateAddress } from './address';

// KAN-152: the add-address form. The server checks again; the zone is the server's call.
const ok = {
  title: 'خانه',
  fullText: 'خیابان امام، کوچه‌ی ۱۲',
  plaque: '۱۲',
  unit: '',
  recipientName: 'امیر',
  recipientPhone: '۰۹۱۳۱۲۳۴۵۶۷',
  location: { lat: 32.01, lng: 51.87 },
};

describe('address schema', () => {
  it('accepts a full address and normalizes digits', () => {
    const r = validateAddress(ok);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.body.recipientPhone).toBe('09131234567');
      expect(r.body.plaque).toBe('12');
      expect(r.body).not.toHaveProperty('unit');
    }
  });

  it('never saves an address without coordinates', () => {
    const r = validateAddress({ ...ok, location: null });
    expect(r).toEqual({ ok: false, errors: expect.objectContaining({ location: expect.any(String) }) });
  });

  it('checks title, details, plaque, unit and the recipient', () => {
    const r = validateAddress({
      ...ok,
      title: '',
      fullText: 'کم',
      plaque: '123456',
      unit: 'الف',
      recipientName: 'ا',
      recipientPhone: '0912',
    });
    expect(r.ok).toBe(false);
    if (!r.ok)
      expect(Object.keys(r.errors).sort()).toEqual(
        ['fullText', 'plaque', 'recipientName', 'recipientPhone', 'title', 'unit'].sort(),
      );
  });
});
