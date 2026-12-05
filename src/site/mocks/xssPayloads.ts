/**
 * Shared XSS payloads (KAN-172): used by the mock «malicious data» scenario and by the tests. Every payload
 * sets `window.__xss` if it ever runs. No imports, so Playwright can load this file directly.
 */
export const XSS_FLAG = '__xss';

export const XSS_TEXT = [
  '<script>window.__xss=1</script>',
  '<img src=x onerror="window.__xss=1">',
  '"><svg onload=window.__xss=1>',
  "'><iframe src=javascript:window.__xss=1>",
  '‮خطر‬',
];

/** One string with every text payload; short enough for a 60-character name field it is cut by the form. */
export const XSS_ALL = XSS_TEXT.join(' ');
/** A short payload that fits name fields (≤ 60). */
export const XSS_SHORT = '<img src=x onerror=window.__xss=1>';
export const XSS_HREFS = [
  'javascript:window.__xss=1',
  ' JaVaScRiPt:window.__xss=1',
  'data:text/html,<script>window.__xss=1</script>',
];

/** localStorage switch of the mock builds: every text of every API answer carries the payloads. */
export const XSS_SCENARIO_KEY = 'dk-mock-scenario';

const PERSIAN = /[؀-ۿ]/;
const LINK_KEY = /^(url|href|link)$/i;

/**
 * Puts the payloads into every human text of an API answer (strings with Persian letters), and a
 * `javascript:` address into every link field. Ids, enums, times and image addresses are left alone so
 * the pages still work.
 */
export function poison(value: unknown, key = ''): unknown {
  if (typeof value === 'string') {
    if (LINK_KEY.test(key)) return XSS_HREFS[0];
    return PERSIAN.test(value) ? `${XSS_ALL} ${value}` : value;
  }
  if (Array.isArray(value)) return value.map((v) => poison(v, key));
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, poison(v, k)]));
  return value;
}
