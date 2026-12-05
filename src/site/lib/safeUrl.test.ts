import { describe, expect, it } from 'vitest';
import { safeUrl } from './safeUrl';

// KAN-131: every link taken from data or config passes through safeUrl (ROADMAP-SITE §2).
describe('safeUrl', () => {
  it.each([
    'https://example.com/a?b=1',
    'http://example.com',
    'tel:+982112345678',
    'mailto:hi@example.com',
    '/restaurants?cat=pizza',
    '#how',
  ])('keeps %s', (url) => expect(safeUrl(url)).toBe(url));

  it.each([
    'javascript:alert(1)',
    ' JavaScript:alert(1)',
    'data:text/html,x',
    'vbscript:x',
    '//evil.example',
    '/\\evil.example',
    'evil.example',
    // KAN-171: malicious table.
    'JaVaScRiPt:alert(1)',
    '\tjavascript:alert(1)',
    'java\tscript:alert(1)',
    'java\nscript:alert(1)',
    '\u0000javascript:alert(1)',
    'javascript&colon;alert(1)',
    'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
    'DATA:image/svg+xml,<svg onload=alert(1)>',
    'blob:https://example.com/x',
    'file:///etc/passwd',
    ' https://example.com',
    '\\\\evil.example',
    '',
    undefined,
  ])('drops %s', (url) => expect(safeUrl(url)).toBeUndefined());
});
