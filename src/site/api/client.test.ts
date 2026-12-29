import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { server } from '@/mocks/node';
import { CLIENT_HEADER, createSiteApi, createSiteRestaurantApi } from './client';

// KAN-135: the site reads the same contract through the same HTTP layer.
describe('site API client', () => {
  it('reads the restaurant list', async () => {
    const { data } = await createSiteApi().GET('/restaurants');
    expect(data?.items?.length).toBeGreaterThan(0);
  });

  it('turns a 500 into a full-page error kind', async () => {
    server.use(http.get('*/v1/restaurants', () => HttpResponse.json({}, { status: 500 })));
    await expect(createSiteApi({ retries: 0 }).GET('/restaurants')).rejects.toMatchObject({ kind: 'e500' });
  });

  // Backend review 2026-12-07: the server tells site requests apart by this header (D-193).
  it('names each client in X-Loghmechi-Client the way the backend checks it', async () => {
    const seen: (string | null)[] = [];
    server.use(
      http.get('*/v1/restaurants', ({ request }) => {
        seen.push(request.headers.get(CLIENT_HEADER));
        return HttpResponse.json({ items: [] });
      }),
      http.get('*/v1/r/me', ({ request }) => {
        seen.push(request.headers.get(CLIENT_HEADER));
        return HttpResponse.json({});
      }),
    );
    await createSiteApi().GET('/restaurants');
    await createSiteRestaurantApi().GET('/r/me');
    expect(seen).toEqual(['customer-web', 'restaurant-web']);
  });

  it('the session refresh after a 401 carries the header and a JSON body', async () => {
    let refresh: (string | null)[] = [];
    let first = true;
    server.use(
      http.get('*/v1/me', () => {
        if (!first) return HttpResponse.json({ id: 'u1', phone: '09120000000' });
        first = false;
        return HttpResponse.json({}, { status: 401 });
      }),
      http.post('*/v1/auth/refresh', ({ request }) => {
        refresh = [request.headers.get(CLIENT_HEADER), request.headers.get('Content-Type')];
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await createSiteApi().GET('/me');
    expect(refresh).toEqual(['customer-web', 'application/json']);
  });

  // One lc_csrf serves both roles: after the owner signs in, the customer's next write is refused once.
  it('a write refused with 403 fetches its own CSRF token and is sent once more', async () => {
    const sent: string[] = [];
    server.use(
      http.get('*/v1/auth/csrf', () => HttpResponse.json({ token: 't' })),
      http.patch('*/v1/me', async ({ request }) => {
        sent.push(await request.text());
        return sent.length === 1
          ? HttpResponse.json({}, { status: 403 })
          : HttpResponse.json({ id: 'u1', phone: '09120000000' });
      }),
    );
    const { data } = await createSiteApi().PATCH('/me', { body: { name: 'سارا' } });
    expect(data?.id).toBe('u1');
    expect(sent).toEqual([JSON.stringify({ name: 'سارا' }), JSON.stringify({ name: 'سارا' })]);
  });
});
