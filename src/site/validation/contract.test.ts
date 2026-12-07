import { normalizeReferral } from '@/lib/referral';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { CANCEL_REASONS, PHOTO_MAX_COUNT, REPORT_TYPES } from '@/features/orderForms';
import { validateAddress, type AddressForm } from './address';
import { validateApply, VEHICLES, type PartnerKind } from './apply';
import { loginSchema, parseCode } from './login';
import { NOTE_MAX, ratingSchema, RATING_TEXT_MAX } from './order';
import { validateEditProfile } from './editProfile';
import { profileSchema } from './profile';
import { validateCancel, validateReport } from './report';
import { SUPPORT_TEXT_MAX, validateSupportMessage } from './support';

/**
 * KAN-173: every rule of the site's zod schemas is also written in the OpenAPI contract, so the server can
 * enforce the same thing (the site is never the only line of defence). For each field, boundary values are
 * checked with zod AND with the contract's JSON Schema (ajv): both must agree. A difference fails here.
 */
const root = path.resolve(import.meta.dirname, '../../..');
type Doc = { paths: Record<string, Record<string, Op>>; components: { schemas: Record<string, unknown> } };
type Op = { requestBody?: { content: { 'application/json': { schema: object } } } };
const load = (f: string) => parse(readFileSync(path.join(root, f), 'utf8')) as Doc;
const customer = load('contract/dokoon-openapi.yaml');
const restaurant = load('restaurant/dokoon-restaurant-openapi.yaml');

function bodyValidator(doc: Doc, route: string, method: string) {
  const schema = doc.paths[route]?.[method]?.requestBody?.content['application/json'].schema;
  if (!schema) throw new Error(`${method.toUpperCase()} ${route} has no JSON body in the contract`);
  const ajv = new Ajv2020({ strict: false, allErrors: true });
  ajv.addSchema({ $id: 'doc', components: doc.components });
  // Local refs (#/components/…) point into the document registered as 'doc'.
  const fixed = JSON.parse(JSON.stringify(schema).replaceAll('"#/components/', '"doc#/components/'));
  const validate = ajv.compile(fixed);
  return (body: unknown) => validate(body) as boolean;
}

const s = (n: number, ch = 'ب') => ch.repeat(n);
const PHONES = {
  '09123456789': true,
  '0912345678': false,
  '091234567890': false,
  '08123456789': false,
  '': false,
};

describe('sign-in (POST /auth/otp/request, /r/auth/otp/request, /auth/otp/verify)', () => {
  const customerReq = bodyValidator(customer, '/auth/otp/request', 'post');
  const ownerReq = bodyValidator(restaurant, '/r/auth/otp/request', 'post');
  it.each(Object.entries(PHONES))('phone %s', (phone, ok) => {
    expect(loginSchema.safeParse({ phone, terms: true }).success).toBe(ok);
    expect(customerReq({ phone })).toBe(ok);
    expect(ownerReq({ phone })).toBe(ok);
  });

  const verify = bodyValidator(customer, '/auth/otp/verify', 'post');
  const ownerVerify = bodyValidator(restaurant, '/r/auth/otp/verify', 'post');
  it.each(['1234', '123456', '12a4', '', '12 4'])('code %s', (code) => {
    const ok = parseCode(code, code.length || 1) !== null;
    expect(verify({ phone: '09123456789', code })).toBe(ok);
    expect(ownerVerify({ phone: '09123456789', code })).toBe(ok);
  });
});

describe('profile (PATCH /me)', () => {
  const me = bodyValidator(customer, '/me', 'patch');
  it.each([s(1), s(2), s(60), s(61)])('name of %#', (name) => {
    expect(me({ name })).toBe(profileSchema.safeParse({ name, referral: '' }).success);
  });
  it.each([s(1), s(2), s(60), s(61)])('account edit name of %#', (name) => {
    const z = validateEditProfile({ name });
    expect(me(z.ok ? z.body : { name })).toBe(z.ok);
  });
  it.each(['DOKOON-AB12', 'DOKOON-', 'dokoon-ab', 'X-1', 'DOKOON-A B', 'ab12cd34'])(
    'referral %s',
    (referralCode) => {
      // The form normalizes (prefix, upper case, D-193); the server receives what the form sends.
      const sent = normalizeReferral(referralCode);
      expect(me({ name: 'سارا', referralCode: sent })).toBe(
        profileSchema.safeParse({ name: 'سارا', referral: referralCode }).success,
      );
    },
  );
});

describe('address (POST /addresses → AddressInput)', () => {
  const add = bodyValidator(customer, '/addresses', 'post');
  const base: AddressForm = {
    title: 'خانه',
    fullText: 'تهران، خیابان آزادی، کوچه‌ی یک',
    plaque: '12',
    unit: '3',
    recipientName: 'سارا',
    recipientPhone: '09123456789',
    location: { lat: 35.7, lng: 51.4 },
  };
  const cases: [keyof AddressForm, unknown][] = [
    ['title', ''],
    ['title', s(1)],
    ['title', s(30)],
    ['title', s(31)],
    ['fullText', s(4)],
    ['fullText', s(5)],
    ['fullText', s(200)],
    ['fullText', s(201)],
    ['plaque', '12345'],
    ['plaque', '123456'],
    ['plaque', '12a'],
    ['unit', '1234'],
    ['unit', '12345'],
    ['unit', 'x'],
    ['recipientName', s(1)],
    ['recipientName', s(2)],
    ['recipientName', s(60)],
    ['recipientName', s(61)],
    ...Object.keys(PHONES).map((p): [keyof AddressForm, unknown] => ['recipientPhone', p]),
  ];
  it.each(cases)('%s = %s', (field, value) => {
    const form = { ...base, [field]: value } as AddressForm;
    const zod = validateAddress(form);
    // What the form would send: optional digits are left out when empty.
    const body = zod.ok ? zod.body : { ...form, location: form.location };
    expect(add(body)).toBe(zod.ok);
  });
});

describe('cooperation request (POST /partner-requests)', () => {
  const apply = bodyValidator(customer, '/partner-requests', 'post');
  const base: Record<PartnerKind, Record<string, string>> = {
    restaurant: {
      name: 'علی رضایی',
      phone: '09123456789',
      cityId: 'thr',
      business: 'کباب‌سرا',
      address: 'تهران، ونک',
    },
    courier: { name: 'علی رضایی', phone: '09123456789', cityId: 'thr', vehicle: VEHICLES[0], area: 'ونک' },
  };
  const send = (kind: PartnerKind, v: Record<string, string>) => {
    const { name, phone, cityId, ...extra } = v;
    return { kind, name, phone, cityId, extra };
  };
  const cases: [PartnerKind, string, string][] = [
    ['restaurant', 'name', s(1)],
    ['restaurant', 'name', s(2)],
    ['restaurant', 'name', s(60)],
    ['restaurant', 'name', s(61)],
    ['restaurant', 'phone', '0912'],
    ['restaurant', 'cityId', ''],
    ['restaurant', 'business', s(1)],
    ['restaurant', 'business', s(60)],
    ['restaurant', 'business', s(61)],
    ['restaurant', 'address', s(4)],
    ['restaurant', 'address', s(300)],
    ['restaurant', 'address', s(301)],
    ['courier', 'vehicle', 'کامیون'],
    ['courier', 'vehicle', VEHICLES[2]],
    ['courier', 'area', s(1)],
    ['courier', 'area', s(120)],
    ['courier', 'area', s(121)],
  ];
  it.each(cases)('%s %s = %s', (kind, field, value) => {
    const values = { ...base[kind], [field]: value };
    expect(apply(send(kind, values))).toBe(validateApply(kind, values).ok);
  });
  it('an extra field of the other kind is refused by both', () => {
    const values = { ...base.courier, business: 'x' };
    expect(apply(send('courier', values))).toBe(false);
  });
});

describe('order forms (cancel, report, rating, note)', () => {
  const cancel = bodyValidator(customer, '/orders/{id}/cancel', 'post');
  const report = bodyValidator(customer, '/orders/{id}/report', 'post');
  const rating = bodyValidator(customer, '/orders/{id}/rating', 'post');
  const order = bodyValidator(customer, '/orders', 'post');

  it('every cancel reason and report type of the forms is in the contract, and only those', () => {
    for (const r of CANCEL_REASONS) expect(cancel({ reasonId: r.id }), r.id).toBe(true);
    for (const t of REPORT_TYPES) expect(report({ typeId: t.id, text: 'سرد بود' }), t.id).toBe(true);
    const enumOf = (route: string, field: string) =>
      (
        customer.paths[route].post.requestBody!.content['application/json'].schema as {
          properties: Record<string, { enum: string[] }>;
        }
      ).properties[field].enum;
    expect(enumOf('/orders/{id}/cancel', 'reasonId')).toEqual(CANCEL_REASONS.map((r) => r.id));
    expect(enumOf('/orders/{id}/report', 'typeId')).toEqual(REPORT_TYPES.map((t) => t.id));
  });

  it.each([
    [CANCEL_REASONS[0].id, ''],
    ['nope', ''],
    [CANCEL_REASONS[0].id, s(300)],
    [CANCEL_REASONS[0].id, s(301)],
  ])('cancel %s with text of %#', (reasonId, text) => {
    const z = validateCancel({ reasonId, text });
    expect(cancel(z.ok ? z.body : { reasonId, text })).toBe(z.ok);
  });

  it.each([
    [REPORT_TYPES[0].id, s(2), 0],
    [REPORT_TYPES[0].id, s(3), 0],
    [REPORT_TYPES[0].id, s(500), 0],
    [REPORT_TYPES[0].id, s(501), 0],
    ['nope', s(10), 0],
    [REPORT_TYPES[0].id, s(10), PHOTO_MAX_COUNT],
    [REPORT_TYPES[0].id, s(10), PHOTO_MAX_COUNT + 1],
  ])('report %s, text %#', (typeId, text, photos) => {
    const photoIds = Array.from({ length: photos }, (_, i) => `u${i}`);
    const z = validateReport({ typeId, text, photoIds });
    expect(report(z.ok ? z.body : { typeId, text, photoUploadIds: photoIds })).toBe(z.ok);
  });

  it.each([
    [0, undefined, ''],
    [1, undefined, ''],
    [5, 5, s(RATING_TEXT_MAX)],
    [6, undefined, ''],
    [5, 0, ''],
    [4, 3, s(RATING_TEXT_MAX + 1)],
  ])('rating %i / courier %s / text %#', (restaurantStars, courierStars, text) => {
    const body = { restaurantStars, ...(courierStars === undefined ? {} : { courierStars }), text };
    expect(rating(body)).toBe(ratingSchema.safeParse(body).success);
  });

  it('the cart note limit is the contract one', () => {
    const draft = {
      restaurantId: 'r1',
      lines: [{ foodId: 'f1', qty: 1 }],
      addressId: 'a1',
      payMethod: 'cash',
    };
    expect(order({ ...draft, note: s(NOTE_MAX) })).toBe(true);
    expect(order({ ...draft, note: s(NOTE_MAX + 1) })).toBe(false);
  });
});

describe('support message (POST /support/messages)', () => {
  const message = bodyValidator(customer, '/support/messages', 'post');
  it.each(['سلام', ' سلام ', '', '   ', s(SUPPORT_TEXT_MAX), s(SUPPORT_TEXT_MAX + 1)])('text %#', (text) => {
    const z = validateSupportMessage(text);
    expect(message(z.ok ? z.body : { text })).toBe(z.ok);
  });
});
