import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetServiceArea, withServiceArea } from './serviceArea';

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const server = () =>
  vi.fn(async (input: RequestInfo | URL) => {
    const q = new URL((input as Request).url).searchParams;
    if (q.get('cityId') === 'shahreza') return answer(400, { code: 'BAD_REQUEST' });
    if (q.get('lat') === '35.7') return answer(422, { code: 'OUT_OF_ZONE' });
    return answer(200, { ok: true });
  });
const asked = (send: ReturnType<typeof server>) =>
  send.mock.calls.map(([r]) => new URL((r as Request).url).search);
const base = 'http://localhost/v1';

describe('withServiceArea', () => {
  beforeEach(() => forgetServiceArea());

  it('an unknown saved city and a far address still give the lists, and are not asked with again', async () => {
    const send = server();
    const get = withServiceArea(send as unknown as typeof fetch);
    expect((await get(`${base}/home?cityId=shahreza&lat=35.7&lng=51.4`)).status).toBe(200);
    expect(asked(send).at(-1)).toBe('');
    send.mockClear();
    expect((await get(`${base}/restaurants?sort=rating&lat=35.7&lng=51.4`)).status).toBe(200);
    expect(asked(send)).toEqual(['?sort=rating']);
  });

  it('a served address keeps its point', async () => {
    const send = server();
    await withServiceArea(send as unknown as typeof fetch)(`${base}/home?cityId=nain&lat=32.8&lng=53.0`);
    expect(asked(send)).toEqual(['?cityId=nain&lat=32.8&lng=53.0']);
  });

  it('leaves other requests and other errors alone', async () => {
    const send = vi.fn(async () => answer(422, { code: 'VALIDATION_FAILED' }));
    const get = withServiceArea(send as unknown as typeof fetch);
    expect((await get(`${base}/zones/check?lat=35.7&lng=51.4`)).status).toBe(422);
    expect((await get(`${base}/search?q=a&lat=35.7&lng=51.4`)).status).toBe(422);
    expect(send).toHaveBeenCalledTimes(2);
  });
});
