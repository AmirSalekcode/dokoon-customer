import { codeStatus, normalizeCode, parseCode, type CodeForm } from './discountCode';

const TODAY = '2026-12-20';
const ok: CodeForm = {
  code: 'loghme10',
  payer: 'LOGHMECHI',
  restaurantId: '',
  type: 'PERCENT',
  value: '۱۰',
  cap: '',
  minOrder: '',
  usageLimit: '۱۰۰',
  perUserLimit: '1',
  expiresDay: '2026-12-31',
};

describe('discount code form', () => {
  it('normalizes the code and digits', () => {
    expect(normalizeCode(' loghme ۱۰ ')).toBe('LOGHME10');
    const r = parseCode(ok, TODAY);
    expect(r).toMatchObject({ ok: true, data: { code: 'LOGHME10', value: 10, cap: null, usageLimit: 100 } });
  });
  it.each([
    ['short code', { code: 'AB1' }, 'code'],
    ['symbol in code', { code: 'OFF-10' }, 'code'],
    ['long code', { code: 'A'.repeat(21) }, 'code'],
    ['restaurant payer without a restaurant', { payer: 'RESTAURANT' as const }, 'restaurantId'],
    ['percent 0', { value: '0' }, 'value'],
    ['percent 91', { value: '91' }, 'value'],
    ['amount below 1000', { type: 'AMOUNT' as const, value: '999' }, 'value'],
    ['zero usage', { usageLimit: '0' }, 'usageLimit'],
    ['per-user above total', { usageLimit: '2', perUserLimit: '3' }, 'perUserLimit'],
    ['expiry in the past', { expiresDay: '2026-12-19' }, 'expiresDay'],
    ['no expiry', { expiresDay: '' }, 'expiresDay'],
    ['broken cap', { cap: 'abc' }, 'cap'],
  ])('refuses: %s', (_n, patch, key) => {
    const r = parseCode({ ...ok, ...patch }, TODAY);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors)).toContain(key);
  });
  it('expiring today is fine; a restaurant payer sends its id; an amount code drops the cap', () => {
    expect(parseCode({ ...ok, expiresDay: TODAY }, TODAY).ok).toBe(true);
    const r = parseCode(
      { ...ok, payer: 'RESTAURANT', restaurantId: 'r1', type: 'AMOUNT', value: '20000', cap: '5000' },
      TODAY,
    );
    expect(r).toMatchObject({ ok: true, data: { restaurantId: 'r1', cap: null, value: 20000 } });
  });
});

describe('code status', () => {
  const c = { enabled: true, expiresDay: '2026-12-31', used: 1, usageLimit: 10 };
  it('active, off, expired (inclusive last day), exhausted', () => {
    expect(codeStatus(c, TODAY)).toBe('active');
    expect(codeStatus({ ...c, enabled: false }, TODAY)).toBe('off');
    expect(codeStatus({ ...c, expiresDay: TODAY }, TODAY)).toBe('active');
    expect(codeStatus({ ...c, expiresDay: '2026-12-19' }, TODAY)).toBe('expired');
    expect(codeStatus({ ...c, used: 10 }, TODAY)).toBe('exhausted');
  });
});
