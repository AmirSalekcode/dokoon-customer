import { customerSearch } from './searchQuery';

describe('customer search normalization', () => {
  it.each([
    ['۰۹۱۳ ۱۲۳ ۴۵۶۷', '09131234567'],
    ['٠٩١٣-١٢٣-٤٥٦٧', '09131234567'],
    ['09131234567', '09131234567'],
    ['  ', undefined],
    ['زهرا', 'زهرا'],
    ['زهرا ۱۲', 'زهرا ۱۲'],
  ])('%s → %s', (input, out) => {
    expect(customerSearch(input)).toBe(out);
  });
});
