import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { server } from '@/mocks/node';
import { createSiteApi } from './client';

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
});
