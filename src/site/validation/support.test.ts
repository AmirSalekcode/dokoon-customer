import { describe, expect, it } from 'vitest';
import { SUPPORT_TEXT_MAX, validateSupportMessage } from './support';

// KAN-177: the support message form of the site (same limits as the customer app's support screen).
describe('validateSupportMessage', () => {
  it('sends the trimmed text', () => {
    expect(validateSupportMessage('  سلام  ')).toEqual({ ok: true, body: { text: 'سلام' } });
  });

  it.each(['', '   ', '\n\n'])('refuses an empty message %#', (text) => {
    expect(validateSupportMessage(text)).toEqual({ ok: false, error: 'متن پیام را بنویسید.' });
  });

  it('accepts the longest message and refuses one more character', () => {
    expect(validateSupportMessage('ب'.repeat(SUPPORT_TEXT_MAX)).ok).toBe(true);
    expect(validateSupportMessage('ب'.repeat(SUPPORT_TEXT_MAX + 1))).toEqual({
      ok: false,
      error: 'پیام حداکثر ۱٬۰۰۰ نویسه است.',
    });
  });
});
