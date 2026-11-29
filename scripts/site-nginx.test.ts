import { describe, expect, it } from 'vitest';
import { apiOrigin, renderSiteNginx } from './site-nginx.mjs';

// KAN-127: the site CSP allows connect-src only to 'self' + the API origin from VITE_API_BASE_URL (build env).
describe('apiOrigin', () => {
  it('is empty for no API URL or a same-origin path', () => {
    expect(apiOrigin('')).toBe('');
    expect(apiOrigin(undefined)).toBe('');
    expect(apiOrigin('/api/v1')).toBe('');
  });

  it('keeps only the origin of an http(s) URL', () => {
    expect(apiOrigin('https://api.example.test/v1')).toBe('https://api.example.test');
    expect(apiOrigin('http://127.0.0.1:4020/v1?x=1')).toBe('http://127.0.0.1:4020');
  });

  it('rejects other schemes and header-breaking input', () => {
    for (const bad of [
      'javascript:alert(1)',
      'data:text/html,x',
      'ftp://x.test',
      'not a url',
      'https://a.test"; script-src *',
    ])
      expect(() => apiOrigin(bad), bad).toThrow();
  });
});

describe('renderSiteNginx', () => {
  const tpl = `add_header Content-Security-Policy "connect-src 'self'__API_ORIGIN__; frame-ancestors 'none'" always;`;

  it('adds the API origin to connect-src', () => {
    expect(renderSiteNginx(tpl, 'https://api.example.test/v1')).toContain(
      "connect-src 'self' https://api.example.test;",
    );
  });

  it("leaves connect-src 'self' when the API is same-origin", () => {
    expect(renderSiteNginx(tpl, '')).toContain("connect-src 'self';");
    expect(renderSiteNginx(tpl, '')).not.toContain('__API_ORIGIN__');
  });

  it('refuses a template without the placeholder', () => {
    expect(() => renderSiteNginx('server {}', '')).toThrow(/__API_ORIGIN__/);
  });
});
