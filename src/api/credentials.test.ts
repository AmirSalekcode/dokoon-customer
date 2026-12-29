import { afterEach, expect, it, vi } from 'vitest';
import { createPanelApi } from '@/panel/api/client';
import { createApi } from './client';

afterEach(() => vi.unstubAllGlobals());

// The site's cookie session lives on the same host in some setups; the token apps must not send it.
it('the customer app and the panel never send cookies', async () => {
  const sent: string[] = [];
  vi.stubGlobal('fetch', async (r: Request) => {
    sent.push(r.credentials);
    return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  await createApi('http://localhost/v1').GET('/home');
  await createApi('http://localhost/v1').POST('/auth/otp/request', { body: { phone: '09110000001' } });
  await createPanelApi('http://localhost/v1').GET('/r/settings');
  expect(sent).toEqual(['omit', 'omit', 'omit']);
});
