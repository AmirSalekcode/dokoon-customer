import { expiryState } from './expiry';

const NOW = new Date('2026-12-19T10:00:00Z');
describe('document expiry badge', () => {
  it.each([
    [null, 'none'],
    [undefined, 'none'],
    ['garbage', 'none'],
    ['2026-12-18', 'expired'],
    ['2026-12-19', 'soon'],
    ['2027-01-18', 'soon'],
    ['2027-01-19', 'ok'],
    ['2028-01-01', 'ok'],
  ])('%s → %s', (date, state) => {
    expect(expiryState(date, NOW)).toBe(state);
  });
  it('uses the Tehran calendar day', () => {
    // 22:00Z is already the next day (+03:30) in Tehran.
    expect(expiryState('2026-12-19', new Date('2026-12-19T21:00:00Z'))).toBe('expired');
  });
});
