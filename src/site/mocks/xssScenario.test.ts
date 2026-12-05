import { afterEach, describe, expect, it, vi } from 'vitest';
import { poison, XSS_ALL, XSS_HREFS, XSS_SCENARIO_KEY } from './xssPayloads';
import { installXssScenario, xssScenarioOn } from './xssScenario';

// KAN-172: the mock «malicious data» scenario.
describe('poison', () => {
  it('puts the payloads into human text and a javascript: address into links, keeping ids and enums', () => {
    const out = poison({
      id: 'naghsh',
      name: 'رستوران نقش',
      status: 'PLACED',
      from: '11:00',
      coverUrl: 'art:dk-kebab',
      socials: [{ title: 'تلگرام', url: 'https://t.me/x' }],
      tags: ['کباب'],
      count: 3,
    });
    expect(out).toEqual({
      id: 'naghsh',
      name: `${XSS_ALL} رستوران نقش`,
      status: 'PLACED',
      from: '11:00',
      coverUrl: 'art:dk-kebab',
      socials: [{ title: `${XSS_ALL} تلگرام`, url: XSS_HREFS[0] }],
      tags: [`${XSS_ALL} کباب`],
      count: 3,
    });
  });
});

describe('installXssScenario', () => {
  const realFetch = window.fetch;
  afterEach(() => {
    window.fetch = realFetch;
    localStorage.clear();
  });

  it('is off unless localStorage asks for it', () => {
    expect(xssScenarioOn()).toBe(false);
    localStorage.setItem(XSS_SCENARIO_KEY, 'xss');
    expect(xssScenarioOn()).toBe(true);
  });

  it('poisons JSON answers of the API only', async () => {
    window.fetch = vi.fn(async (input: RequestInfo | URL) =>
      String(input).includes('/v1/')
        ? Response.json({ name: 'سارا' })
        : new Response('سارا', { headers: { 'content-type': 'text/plain' } }),
    ) as typeof fetch;
    installXssScenario();
    expect(await (await fetch('/api/v1/me')).json()).toEqual({ name: `${XSS_ALL} سارا` });
    expect(await (await fetch('/fonts/x')).text()).toBe('سارا');
  });
});
