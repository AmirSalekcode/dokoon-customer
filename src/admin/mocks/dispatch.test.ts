import { readFileSync } from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import { beforeEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { server } from '@/mocks/node';
import { adminHandlers, DEMO_PASSWORD, resetAdminMock } from './handlers';
import { liveOrdersFor } from './orders';

// KAN-273 (DR-1): admin mock for D-245 (dispatch settings), D-251 (fault costs), D-250 (partner terms).
const BASE = 'http://admin.test/v1/admin';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>;
const call = (method: string, p: string, body?: unknown) =>
  fetch(`${BASE}${p}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const json = async (res: Response) => (await res.json()) as Json;
const doc = parse(
  readFileSync(path.resolve(__dirname, '../../../contract/dokoon-admin-openapi.yaml'), 'utf8'),
) as {
  components: Record<string, unknown>;
};
const ajv = new Ajv2020({ strict: false, allErrors: true, validateFormats: false });
ajv.addSchema({ $id: 'doc', components: doc.components });
const matches = (schema: string, value: unknown) => {
  const v = ajv.compile({ $ref: `doc#/components/schemas/${schema}` });
  return v(value) ? [] : v.errors;
};
const risk = { reason: 'تغییر آزمایشی برای تست', password: DEMO_PASSWORD };

beforeEach(() => {
  server.use(...adminHandlers);
  resetAdminMock();
  document.cookie = 'dk_mock_admin=a1; Path=/';
});

describe('dispatch settings (D-245)', () => {
  it('serves the initial server values and validates a risky save', async () => {
    const d = await json(await call('GET', '/settings/dispatch'));
    expect(d).toMatchObject({ leadMinutes: 4, repeatSeconds: 60 });
    expect(d.waves).toEqual([
      { radiusKm: 3, seconds: 60 },
      { radiusKm: 6, seconds: 60 },
      { radiusKm: null, seconds: 60 },
    ]);
    expect(matches('DispatchSettings', d)).toEqual([]);
    const next = {
      ...d,
      leadMinutes: 6,
      waves: [
        { radiusKm: 2, seconds: 45 },
        { radiusKm: null, seconds: 60 },
      ],
    };
    expect(
      (await call('PUT', '/settings/dispatch', { ...next, reason: 'کوتاه', password: DEMO_PASSWORD })).status,
    ).toBe(400);
    expect(
      (await call('PUT', '/settings/dispatch', { ...next, waves: [{ radiusKm: 0, seconds: 5 }], ...risk }))
        .status,
    ).toBe(400);
    const saved = await json(await call('PUT', '/settings/dispatch', { ...next, ...risk }));
    expect(saved.leadMinutes).toBe(6);
    expect((await json(await call('GET', '/settings/dispatch'))).waves).toHaveLength(2);
  });
});

describe('fault costs (D-251)', () => {
  it('null percent means the restaurant commission rate; a number is saved', async () => {
    const f = await json(await call('GET', '/settings/fault-costs'));
    expect(f).toMatchObject({ faultCancelFeePercent: null });
    expect(matches('FaultCostSettings', f)).toEqual([]);
    expect((await call('PUT', '/settings/fault-costs', { faultCancelFeePercent: 120, ...risk })).status).toBe(
      400,
    );
    expect(
      (await json(await call('PUT', '/settings/fault-costs', { faultCancelFeePercent: 15, ...risk })))
        .faultCancelFeePercent,
    ).toBe(15);
  });
});

describe('partner terms and live dispatch (D-250, D-245)', () => {
  it('a changed partner terms text raises the version', async () => {
    const g = await json(await call('GET', '/settings/general'));
    expect(g.partnerTermsVersion).toBe('v1');
    const { partnerTermsVersion: _v, settlementShebaMasked: _s, ...rest } = g;
    const saved = await json(
      await call('PUT', '/settings/general', { ...rest, partnerTerms: 'متن تازه', ...risk }),
    );
    expect(saved.partnerTermsVersion).toBe('v2');
    const same = await json(
      await call('PUT', '/settings/general', { ...rest, partnerTerms: 'متن تازه', ...risk }),
    );
    expect(same.partnerTermsVersion).toBe('v2');
  });

  it('live orders carry dispatch; NOT_FOUND is «پیک پیدا نشد»', () => {
    const live = liveOrdersFor(null);
    expect(matches('LiveOrders', live)).toEqual([]);
    expect(live.items.filter((o) => o.dispatch?.state === 'NOT_FOUND')).toHaveLength(1);
    expect(live.items.filter((o) => o.dispatch?.state === 'SEARCHING')).toHaveLength(1);
  });
});
