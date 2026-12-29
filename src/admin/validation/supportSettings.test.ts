import { parseSupport, ROLES, type SupportForm } from './supportSettings';

const base = (): SupportForm => ({
  phone: '',
  priorityPhone: '',
  hours: Array.from({ length: 7 }, () => ({ from: '', to: '' })),
  holidays: [],
  grace: '15',
  maxCount: '3',
  maxMb: '5',
  types: ['image/jpeg', 'image/png', 'image/webp'],
  reasons: {
    CUSTOMER: [{ code: 'order', label: 'مشکل سفارش', active: true, orderRequired: true, isNew: false }],
    RESTAURANT: [],
    COURIER: [],
  },
  rejects: [],
  faq: [],
  courierFaq: [],
});

describe('support settings form', () => {
  it('empty phone and empty hours are valid and become null (apps hide the call button / hours)', () => {
    const r = parseSupport(base());
    expect(r).toMatchObject({
      ok: true,
      data: { phone: null, restaurantPriorityPhone: null, workingHours: null },
    });
  });
  it('normalizes Persian digits in phones and keeps 5 MB as bytes', () => {
    const r = parseSupport({ ...base(), phone: '۰۲۱-۱۲۳۴۵۶۷۸' });
    expect(r).toMatchObject({
      ok: true,
      data: { phone: '02112345678', attachments: { maxBytes: 5 * 1048576 } },
    });
  });
  it.each(['12345', '0', '09123456789012', 'abc'])('refuses phone %s', (phone) => {
    const r = parseSupport({ ...base(), phone });
    expect(r.ok).toBe(false);
  });
  it('a day range needs 24h times with the end after the start; an empty day stays closed', () => {
    const f = base();
    f.hours[0] = { from: '09:00', to: '17:00' };
    expect(parseSupport(f)).toMatchObject({
      ok: true,
      data: { workingHours: { days: [{ day: 0, ranges: [{ from: '09:00', to: '17:00' }] }] } },
    });
    f.hours[1] = { from: '18:00', to: '09:00' };
    expect(parseSupport(f).ok).toBe(false);
    f.hours[1] = { from: '9', to: '' };
    expect(parseSupport(f).ok).toBe(false);
  });
  it('holidays alone make a (days-less) hours object', () => {
    expect(parseSupport({ ...base(), holidays: ['2027-03-21', '2027-03-20'] })).toMatchObject({
      ok: true,
      data: { workingHours: { days: [], holidays: ['2027-03-20', '2027-03-21'] } },
    });
  });
  it.each([
    ['grace 241', { grace: '241' }],
    ['3 digits+ grace', { grace: '1000' }],
    ['11 photos', { maxCount: '11' }],
    ['0 MB', { maxMb: '0' }],
    ['21 MB', { maxMb: '21' }],
    ['no types with photos allowed', { types: [] }],
  ])('refuses %s', (_n, patch) => {
    expect(parseSupport({ ...base(), ...patch }).ok).toBe(false);
  });
  it('0 photos needs no types', () => {
    expect(parseSupport({ ...base(), maxCount: '0', types: [] }).ok).toBe(true);
  });
  it('reasons are grouped per role, codes are unique inside a role and well formed', () => {
    const f = base();
    f.reasons.RESTAURANT = [
      { code: 'menu', label: 'منو', active: true, orderRequired: false, isNew: true },
      { code: 'menu', label: 'منوی دیگر', active: true, orderRequired: false, isNew: true },
    ];
    expect(parseSupport(f).ok).toBe(false);
    f.reasons.RESTAURANT[1].code = 'Bad Code';
    const r = parseSupport(f);
    expect(r.ok).toBe(false);
    f.reasons.RESTAURANT[1].code = 'settlement';
    const ok = parseSupport(f);
    expect(ok.ok && ROLES.map((x) => ok.data.reasons[x].length)).toEqual([1, 2, 0]);
  });
  it('a disabled reason is kept (old tickets still show it)', () => {
    const f = base();
    f.reasons.CUSTOMER[0].active = false;
    expect(parseSupport(f)).toMatchObject({
      ok: true,
      data: { reasons: { CUSTOMER: [{ code: 'order', active: false }] } },
    });
  });
  it('reject reasons: appliesTo needs at least one of delivery / pickup', () => {
    const f = base();
    f.rejects = [
      { id: 'busy', label: 'شلوغی', delivery: true, pickup: false, fault: 'RESTAURANT', isNew: true },
    ];
    expect(parseSupport(f)).toMatchObject({
      ok: true,
      data: { rejectReasons: [{ id: 'busy', fault: 'RESTAURANT', appliesTo: ['DELIVERY'] }] },
    });
    f.rejects[0].delivery = false;
    expect(parseSupport(f).ok).toBe(false);
  });
  it('FAQ needs both question and answer', () => {
    const f = base();
    f.faq = [{ q: 'چطور؟', a: '' }];
    expect(parseSupport(f).ok).toBe(false);
    f.faq = [{ q: 'چطور؟', a: 'اینطور.' }];
    expect(parseSupport(f).ok).toBe(true);
  });
});
