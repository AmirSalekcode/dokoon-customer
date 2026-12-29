import { formatPlate, isValidPlate, normalizePlate } from './plate';

describe('motorcycle plate', () => {
  it.each([
    ['۱۲۳ ۴۵۶۷۸', true],
    ['123-45678', true],
    ['١٢٣٤٥٦٧٨', true],
    ['1234567', false],
    ['123456789', false],
    ['۱۲۳ ط ۴۵', false],
    ['', false],
  ])('%s → %s', (v, ok) => expect(isValidPlate(v)).toBe(ok));
  it('is sent as ASCII digits and shown in two groups', () => {
    expect(normalizePlate('۱۲۳ ۴۵۶۷۸')).toBe('12345678');
    expect(formatPlate('12345678')).toBe('۱۲۳ ۴۵۶۷۸');
    expect(formatPlate('۱۲ب۳۴۵۶۷')).toBe('۱۲ب۳۴۵۶۷');
  });
});
