import { createAdminApi } from './client';

function recorder() {
  const seen: Request[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    seen.push(new Request(input, init));
    return new Response(JSON.stringify({}), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  return { seen, fetchImpl };
}

describe('admin API client (cookie session, CSRF, Idempotency-Key)', () => {
  beforeEach(() => {
    document.cookie = 'lc_csrf=csrf-1; Path=/';
  });
  afterEach(() => {
    document.cookie = 'lc_csrf=; Max-Age=0; Path=/';
  });

  it('sends the CSRF token, a new Idempotency-Key and the client header on a write', async () => {
    const { seen, fetchImpl } = recorder();
    const api = createAdminApi({ baseUrl: 'http://localhost/api/v1', fetchImpl });
    await api.POST('/admin/auth/logout');
    await api.POST('/admin/auth/logout');
    const [a, b] = seen;
    expect(a.url).toBe('http://localhost/api/v1/admin/auth/logout');
    expect(a.headers.get('X-CSRF-Token')).toBe('csrf-1');
    expect(a.headers.get('X-Loghmechi-Client')).toBe('admin-web');
    expect(a.credentials).toBe('include');
    expect(a.headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/);
    expect(b.headers.get('Idempotency-Key')).not.toBe(a.headers.get('Idempotency-Key'));
  });

  it('keeps the Idempotency-Key of the caller (one per user action)', async () => {
    const { seen, fetchImpl } = recorder();
    const api = createAdminApi({ baseUrl: 'http://localhost/api/v1', fetchImpl });
    await api.POST('/admin/auth/logout', { headers: { 'Idempotency-Key': 'key-1' } });
    expect(seen[0].headers.get('Idempotency-Key')).toBe('key-1');
  });

  it('sends neither CSRF nor Idempotency-Key on a read', async () => {
    const { seen, fetchImpl } = recorder();
    const api = createAdminApi({ baseUrl: 'http://localhost/api/v1', fetchImpl });
    await api.GET('/admin/me');
    expect(seen[0].headers.get('X-CSRF-Token')).toBeNull();
    expect(seen[0].headers.get('Idempotency-Key')).toBeNull();
    expect(seen[0].headers.get('X-Loghmechi-Client')).toBe('admin-web');
  });
});
