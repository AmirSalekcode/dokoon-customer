import { parseReply, searchText } from './ticket';

describe('ticket validation', () => {
  it('reply is trimmed and 1…2000 characters', () => {
    expect(parseReply('  سلام  ')).toEqual({ ok: true, text: 'سلام' });
    expect(parseReply('   ').ok).toBe(false);
    expect(parseReply('x'.repeat(2000)).ok).toBe(true);
    expect(parseReply('x'.repeat(2001)).ok).toBe(false);
    expect(parseReply('x'.repeat(1001), 1000).ok).toBe(false);
  });
  it('search normalizes Persian digits and caps at 40', () => {
    expect(searchText(' ۱۰۴۲ ')).toBe('1042');
    expect(searchText('9'.repeat(60))).toHaveLength(40);
  });
});
