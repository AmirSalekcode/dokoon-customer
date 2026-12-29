import { describe, expect, it } from 'vitest';
import { createHttp } from './http';
import { persianBody } from './errorTexts';

const reply = (body: unknown, status = 422) =>
  createHttp({
    fetchImpl: async () =>
      new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  })('http://localhost/v1/x', { method: 'POST' });

describe('Persian error texts', () => {
  it("the backend's English message reaches the screens in Persian; the code stays", async () => {
    const res = await reply({ code: 'PHONE_INVALID', message: 'The mobile number is invalid.' });
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ code: 'PHONE_INVALID', message: 'شماره‌ی موبایل درست نیست' });
  });
  it('an unknown code never shows English', async () => {
    const body = await (await reply({ code: 'SOMETHING_NEW', message: 'Oops' }, 409)).json();
    expect(body.message).toBe('مشکلی پیش آمد؛ دوباره تلاش کنید');
  });
  it('a Persian message is kept as the server wrote it', () => {
    expect(persianBody({ code: 'X', message: 'سلام', fields: { a: 'bad', b: 'بد' } })).toEqual({
      code: 'X',
      message: 'سلام',
      fields: { a: 'این مقدار درست نیست', b: 'بد' },
    });
  });
});
