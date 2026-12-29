import { readFileSync } from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { changePasswordSchema, codeSchema, identifierSchema, loginPasswordSchema } from './auth';
import { rejectReasonSchema } from './request';
import { parseDispatch, parseFaultPercent, parseGeneral, parseLimits } from './settings';
import { riskConfirmSchema } from './risk';
import { commissionSchema, deliveryFormSchema } from './restaurant';
import { BRAND } from '@/brand';

/**
 * KAN-208: every rule of the admin zod schemas (src/admin/validation) is also written in
 * contract/dokoon-admin-openapi.yaml, so the server enforces the same thing. Boundary values are checked with
 * zod AND with the contract's JSON Schema (ajv); both must agree.
 */
const root = path.resolve(import.meta.dirname, '../../..');
type Doc = { paths: Record<string, Record<string, Op>>; components: { schemas: Record<string, unknown> } };
type Op = { requestBody?: { content: { 'application/json': { schema: object } } } };
const doc = parse(readFileSync(path.join(root, 'contract/dokoon-admin-openapi.yaml'), 'utf8')) as Doc;

function bodyValidator(route: string, method = 'post') {
  const schema = doc.paths[route]?.[method]?.requestBody?.content['application/json'].schema;
  if (!schema) throw new Error(`${method.toUpperCase()} ${route} has no JSON body in the contract`);
  const ajv = new Ajv2020({ strict: false, allErrors: true });
  ajv.addSchema({ $id: 'doc', components: doc.components });
  const fixed = JSON.parse(JSON.stringify(schema).replaceAll('"#/components/', '"doc#/components/'));
  const validate = ajv.compile(fixed);
  return (body: unknown) => validate(body) as boolean;
}

describe('POST /admin/auth/login', () => {
  const login = bodyValidator('/admin/auth/login');
  it.each([
    '09123456789',
    '0912345678',
    '08123456789',
    'a@b.ir',
    'a@b',
    'ab',
    '',
    `${'a'.repeat(248)}@d.ir`,
    `${'a'.repeat(249)}@d.ir`,
  ])('identifier %s', (identifier) => {
    const z = identifierSchema.safeParse(identifier);
    expect(login({ identifier: z.success ? z.data : identifier, password: 'password1' })).toBe(z.success);
  });
  it.each(['x'.repeat(7), 'x'.repeat(8), 'x'.repeat(128), 'x'.repeat(129)])('password of %#', (password) => {
    expect(login({ identifier: 'a@b.ir', password })).toBe(loginPasswordSchema.safeParse(password).success);
  });
});

describe('POST /admin/auth/otp/verify', () => {
  const verify = bodyValidator('/admin/auth/otp/verify');
  it.each(['123456', '12345', '1234567', '12a456', ''])('code %s', (code) => {
    expect(verify({ challengeId: 'c1', code })).toBe(codeSchema.safeParse(code).success);
  });
});

describe('POST /admin/auth/password/change', () => {
  const change = bodyValidator('/admin/auth/password/change');
  it.each([
    'short1',
    'abcdefghijk1',
    'abcdefghijkl',
    '123456789012',
    `a1${'x'.repeat(126)}`,
    `a1${'x'.repeat(127)}`,
  ])('new password %s', (next) => {
    const z = changePasswordSchema.safeParse({ code: '1234', current: 'old', next, repeat: next });
    expect(change({ code: '1234', currentPassword: 'old', newPassword: next })).toBe(z.success);
  });
});

describe('RiskConfirm (KAN-213)', () => {
  const ajv = new Ajv2020({ strict: false, allErrors: true });
  const confirm = ajv.compile(doc.components.schemas.RiskConfirm as object);
  // The server trims the reason first, so boundary values are given without outer spaces.
  it.each(['a'.repeat(9), 'a'.repeat(10), 'a'.repeat(500), 'a'.repeat(501)])('reason of %#', (reason) => {
    const body = { reason, password: 'p' };
    expect(confirm(body)).toBe(riskConfirmSchema.safeParse(body).success);
  });
  it.each(['', 'p', 'x'.repeat(128), 'x'.repeat(129)])('password %#', (password) => {
    const body = { reason: 'a'.repeat(10), password };
    expect(confirm(body)).toBe(riskConfirmSchema.safeParse(body).success);
  });
});

describe('restaurant forms (KAN-223)', () => {
  const delivery = bodyValidator('/admin/restaurants/{id}/delivery', 'put');
  const confirm = { reason: 'تغییر به درخواست رستوران', password: 'x' };
  it.each([
    [{ deliveryProvider: 'LOGHMECHI' }],
    [{ deliveryProvider: 'RESTAURANT' }],
    [{ deliveryProvider: 'RESTAURANT', ownCourierFee: 15000, ownCourierRadiusKm: 2.5 }],
    [{ deliveryProvider: 'RESTAURANT', ownCourierFee: 15000, ownCourierRadiusKm: 0 }],
    [{ deliveryProvider: 'RESTAURANT', ownCourierFee: 15000, ownCourierRadiusKm: 3 }],
  ])('delivery body %j', (body) => {
    const z = deliveryFormSchema.safeParse(
      'ownCourierFee' in body
        ? {
            ...body,
            ownCourierFee: String(body.ownCourierFee),
            ownCourierRadiusKm: String(body.ownCourierRadiusKm),
          }
        : body,
    );
    expect(delivery({ ...body, ...confirm })).toBe(z.success);
  });

  const finance = bodyValidator('/admin/restaurants/{id}/finance-overrides', 'put');
  it.each([null, 0, 12, 12.5, 100, 100.5, -1])('commission %s', (rate) => {
    const z = commissionSchema.safeParse(rate === null ? '' : String(rate));
    expect(finance({ commissionRate: rate, debtCap: null, ...confirm })).toBe(z.success);
  });
});

describe('registration decision (KAN-225)', () => {
  const decision = bodyValidator('/admin/registration-requests/{id}/decision');
  it('approve needs no reason', () => {
    expect(decision({ decision: 'APPROVE' })).toBe(true);
  });
  it.each(['', '    ', 'abcd', 'abcde', 'x'.repeat(500), 'x'.repeat(501)])('reject reason %#', (reason) => {
    const z = rejectReasonSchema.safeParse(reason);
    // The contract does not trim; compare on the trimmed text the panel sends.
    expect(decision({ decision: 'REJECT', reason: z.success ? z.data : reason.trim() })).toBe(z.success);
  });
  it('reject without a reason is refused', () => {
    expect(decision({ decision: 'REJECT' })).toBe(false);
  });
});

describe('POST /admin/payments/{id}/refunds (KAN-221)', () => {
  const refund = bodyValidator('/admin/payments/{id}/refunds');
  const ok = {
    payer: 'LOGHMECHI',
    reasonCode: 'other',
    reason: 'برگشت پرداخت تکراری',
    password: 'secret123',
  };
  it.each([0, 1, 285000])('amount %s', (amount) => {
    expect(refund({ ...ok, amount })).toBe(amount >= 1);
  });
  it('payer and reason code are required and limited to the lists', () => {
    expect(refund({ ...ok, amount: 5, payer: 'CUSTOMER' })).toBe(false);
    expect(refund({ ...ok, amount: 5, reasonCode: 'x' })).toBe(false);
    expect(refund({ amount: 5, reasonCode: 'other', reason: ok.reason, password: ok.password })).toBe(false);
  });
});

describe('settings bodies (KAN-237)', () => {
  const limits = bodyValidator('/admin/settings/order-limits', 'put');
  const general = bodyValidator('/admin/settings/general', 'put');
  const confirm = { reason: 'تنظیم تازه بعد از بررسی', password: 'secret123' };
  const ok = { paymentUnknownMin: 5, restaurantMin: 3, courierMin: 5, customerMin: 10, ...confirm };
  it.each(['0', '1', '240', '241', 'x', '1.5'])('limit %s agrees with zod', (v) => {
    const z = parseLimits({
      paymentUnknownMin: '5',
      restaurantMin: v,
      courierMin: '5',
      customerMin: '10',
    });
    const n = Number(v);
    expect(limits({ ...ok, restaurantMin: Number.isNaN(n) ? v : n })).toBe(z.ok);
  });
  it.each(['IR760170000000100099887766', 'IR12', 'ir760170000000100099887766'])('Sheba %s', (sheba) => {
    const z = parseGeneral({
      brand: BRAND.name,
      minVersion: '1.0.0',
      terms: '',
      privacy: '',
      partnerTerms: '',
      settlementHolder: 'شرکت',
      settlementSheba: sheba,
    });
    const body = {
      brand: BRAND.name,
      minVersion: '1.0.0',
      terms: '',
      privacy: '',
      partnerTerms: '',
      settlementHolder: 'شرکت',
      settlementSheba: sheba,
      ...confirm,
    };
    // zod upper-cases the input; the contract takes the normalized value zod produces
    expect(general(z.ok ? { ...body, settlementSheba: z.data.settlementSheba } : body)).toBe(z.ok);
  });
});

describe('dispatch and fault-cost bodies (KAN-274, D-245, D-251)', () => {
  const dispatch = bodyValidator('/admin/settings/dispatch', 'put');
  const fault = bodyValidator('/admin/settings/fault-costs', 'put');
  const confirm = { reason: 'تنظیم تازه بعد از بررسی', password: 'secret123' };
  it.each([
    ['0', '60', '3', '60', '60'],
    ['31', '60', '3', '60', '60'],
    ['4', '14', '3', '60', '60'],
    ['4', '60', '0', '60', '60'],
    ['4', '60', '101', '60', '60'],
    ['4', '60', '', '600', '15'],
    ['4', '60', '3', '601', '60'],
    ['4', '60', '3', '60', '14'],
  ])('lead %s, wave %ss/%skm, last %ss, repeat %ss agree with zod', (lead, s1, km1, s2, rep) => {
    const z = parseDispatch({
      leadMinutes: lead,
      waves: [
        { radiusKm: km1, seconds: s1 },
        { radiusKm: '', seconds: s2 },
      ],
      repeatSeconds: rep,
    });
    const body = {
      leadMinutes: Number(lead),
      waves: [
        { radiusKm: km1 === '' ? null : Number(km1), seconds: Number(s1) },
        { radiusKm: null, seconds: Number(s2) },
      ],
      repeatSeconds: Number(rep),
      ...confirm,
    };
    expect(dispatch(body)).toBe(z.ok);
  });
  it.each(['', '0', '100', '101', '-1', '12.5'])('fault percent %s agrees with zod', (v) => {
    const z = parseFaultPercent(v);
    const n = v === '' ? null : Number(v);
    expect(fault({ faultCancelFeePercent: n, ...confirm })).toBe(z.ok);
  });
});
