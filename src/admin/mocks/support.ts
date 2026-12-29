import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';

/** Support inbox mock (KAN-234, mock builds and tests only): one inbox for the three roles. */
type Detail = components['schemas']['AdminTicketDetail'];
type Me = components['schemas']['AdminMe'];
type Reasons = components['schemas']['AdminTicketReasons']['reasons'];
type Settings = components['schemas']['AdminSupportSettings'];

export interface SupportDeps {
  signedIn: () => Me | null;
  problem: (status: number, code: string, message: string) => Response;
  checkConfirm: (b: { reason?: string; password?: string }) => Response | null;
  logAudit: (
    me: Me,
    action: string,
    target: { id: string; name: string },
    before: unknown,
    after: unknown,
    reason: string,
    kind?: string,
  ) => unknown;
}

const REASONS: Reasons = {
  CUSTOMER: [
    { code: 'cancel_request', label: 'درخواست لغو سفارش', active: true, orderRequired: true },
    { code: 'order', label: 'مشکل سفارش', active: true, orderRequired: true },
    { code: 'payment', label: 'پرداخت', active: true },
    { code: 'old', label: 'دلیل قدیمی', active: false },
  ],
  RESTAURANT: [
    { code: 'settlement', label: 'تسویه', active: true },
    { code: 'menu', label: 'منو', active: true },
  ],
  COURIER: [{ code: 'earnings', label: 'درآمد', active: true }],
};
/** D-269: an unanswered cancel request leads the inbox (food can be ready within minutes). */
const isUrgentCancel = (t: Detail) =>
  t.requesterRole === 'CUSTOMER' && t.reasonCode === 'cancel_request' && t.status !== 'ANSWERED';
const label = (role: keyof Reasons, code: string) =>
  REASONS[role]?.find((r) => r.code === code)?.label ?? code;

function seed(): Detail[] {
  const mk = (
    id: string,
    number: string,
    role: 'CUSTOMER' | 'RESTAURANT' | 'COURIER',
    name: string,
    reasonCode: string,
    status: Detail['status'],
    orderId: string | null,
    over: Partial<Detail> = {},
  ): Detail => ({
    id,
    number,
    requesterRole: role,
    requesterName: name,
    orderId,
    orderNumber: orderId ? orderId.replace('o', '') : null,
    reasonCode,
    reasonLabel: label(role, reasonCode),
    status,
    priority: 'NORMAL',
    archived: false,
    cityId: 'shahreza',
    createdAt: '2026-12-19T10:00:00Z',
    updatedAt: '2026-12-19T10:00:00Z',
    messages: [
      {
        id: `${id}m1`,
        author: 'requester',
        authorName: name,
        text: 'سلام، لطفاً بررسی کنید.',
        createdAt: '2026-12-19T10:00:00Z',
      },
    ],
    order: orderId
      ? {
          number: orderId.replace('o', ''),
          status: 'DELIVERED',
          fulfillmentType: 'DELIVERY',
          deliveryProvider: 'RESTAURANT',
          payMethod: 'cash',
          paymentStatus: 'CASH',
          total: 550_000,
          restaurantName: 'رستوران سنتی شهرضا',
        }
      : null,
    ...over,
  });
  return [
    mk('t1', 'T-101', 'CUSTOMER', 'مریم احمدی', 'order', 'SUBMITTED', 'o1042', {
      priority: 'ACTIVE_ORDER',
      updatedAt: '2026-12-19T09:00:00Z',
    }),
    mk('t2', 'T-102', 'RESTAURANT', 'کافه باغ', 'settlement', 'ANSWERED', null, {
      updatedAt: '2026-12-20T09:00:00Z',
    }),
    mk('t3', 'T-103', 'CUSTOMER', 'علی رضایی', 'payment', 'IN_REVIEW', 'o1043', {
      updatedAt: '2026-12-18T09:00:00Z',
      messages: [
        {
          id: 't3m1',
          author: 'requester',
          authorName: 'علی رضایی',
          text: '<img src=x onerror=alert(1)>',
          attachments: [
            { id: 'a1', url: 'https://cdn.dokoon.example/tickets/a1.jpg', mime: 'image/jpeg', bytes: 1000 },
          ],
          createdAt: '2026-12-18T09:00:00Z',
        },
      ],
    }),
    mk('t4', 'T-104', 'COURIER', 'حسین پیک', 'earnings', 'SUBMITTED', null, { archived: true }),
  ];
}
function seedSettings(): Settings {
  return {
    phone: '03112345678',
    restaurantPriorityPhone: null,
    workingHours: null,
    activeOrderGraceMinutes: 15,
    attachments: { maxCount: 3, maxBytes: 5 * 1024 * 1024, types: ['image/jpeg', 'image/png', 'image/webp'] },
    reasons: structuredClone(REASONS),
    rejectReasons: [
      { id: 'busy', label: 'شلوغی رستوران', fault: 'RESTAURANT', appliesTo: ['DELIVERY', 'PICKUP'] },
    ],
    cityPhones: [{ cityId: 'shahreza', cityName: 'شهرضا', phone: '03199998888' }],
    restaurantFaq: [{ q: 'تسویه کی انجام می‌شود؟', a: 'روزهای ۱۰، ۲۰ و ۳۰ هر ماه.' }],
    courierFaq: [{ q: 'درآمد من کی واریز می‌شود؟', a: 'روزهای ۱۰، ۲۰ و ۳۰ هر ماه.' }],
  };
}
let settings = seedSettings();
export const mockSupportSettings = () => settings;
let tickets = seed();
export const mockTickets = () => tickets;
export const supportMock = { lastQuery: '', lastPut: null as unknown, lastKey: '' };
export function resetSupportMock() {
  tickets = seed();
  settings = seedSettings();
  supportMock.lastQuery = '';
  supportMock.lastPut = null;
  supportMock.lastKey = '';
}

const digits = (s: string) => s.replace(/[۰-۹]/g, (c) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c)));

export function makeSupportHandlers(d: SupportDeps) {
  const p = (path: string) => `*/v1/admin${path}`;
  const gate = (): { me: Me } | { res: Response } => {
    const me = d.signedIn();
    return me ? { me } : { res: d.problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.') };
  };
  const strip = ({ messages: _m, order: _o, ...row }: Detail) => row;
  return [
    http.get(p('/support/settings'), () => {
      const g = gate();
      if ('res' in g) return g.res;
      // a city admin reads it, with only its own city's phone override
      const cityPhones = (settings.cityPhones ?? []).filter(
        (c) => g.me.role === 'super' || c.cityId === g.me.city?.id,
      );
      return HttpResponse.json({ ...settings, cityPhones });
    }),
    http.put(p('/support/settings'), async ({ request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      if (g.me.role !== 'super')
        return d.problem(403, 'FORBIDDEN_ROLE', 'فقط سوپر ادمین می‌تواند تنظیمات را تغییر دهد.');
      const { reason, password, ...body } = (await request.json()) as Settings & {
        reason?: string;
        password?: string;
      };
      const bad = d.checkConfirm({ reason, password });
      if (bad) return bad;
      supportMock.lastPut = body;
      supportMock.lastKey = request.headers.get('Idempotency-Key') ?? '';
      settings = { ...body, cityPhones: settings.cityPhones };
      d.logAudit(
        g.me,
        'SUPPORT_SETTINGS_CHANGED',
        { id: 'support', name: 'تنظیمات پشتیبانی' },
        '—',
        'ذخیره شد',
        reason ?? '',
        'settings',
      );
      return HttpResponse.json(settings);
    }),
    http.get(p('/support/reasons'), () => {
      const g = gate();
      if ('res' in g) return g.res;
      return HttpResponse.json({ reasons: settings.reasons });
    }),
    http.get(p('/support/tickets'), ({ request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const url = new URL(request.url);
      supportMock.lastQuery = url.search;
      const u = url.searchParams;
      const q = digits(u.get('q') ?? '').trim();
      const archived = u.get('archived') === 'true';
      const rows = tickets
        .filter((t) => t.archived === archived)
        .filter((t) => !u.get('role') || t.requesterRole === u.get('role'))
        .filter((t) => !u.get('status') || t.status === u.get('status'))
        .filter((t) => !u.get('reasonCode') || t.reasonCode === u.get('reasonCode'))
        .filter((t) => !q || t.number.includes(q) || (t.orderNumber ?? '').includes(q))
        .sort(
          (a, b) =>
            Number(isUrgentCancel(b)) - Number(isUrgentCancel(a)) ||
            Number(b.priority === 'ACTIVE_ORDER') - Number(a.priority === 'ACTIVE_ORDER') ||
            (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''),
        );
      const page = Math.max(1, Number(u.get('page')) || 1);
      const pageSize = Math.min(100, Math.max(1, Number(u.get('pageSize')) || 20));
      return HttpResponse.json({
        items: rows.slice((page - 1) * pageSize, page * pageSize).map(strip),
        total: rows.length,
        page,
        pageSize,
      });
    }),
    http.get(p('/support/tickets/:id'), ({ params }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const t = tickets.find((x) => x.id === params.id);
      if (!t) return d.problem(404, 'NOT_FOUND', 'تیکت پیدا نشد.');
      if (t.status === 'SUBMITTED') t.status = 'IN_REVIEW';
      return HttpResponse.json(t);
    }),
    http.post(p('/support/tickets/:id/messages'), async ({ params, request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const t = tickets.find((x) => x.id === params.id);
      if (!t) return d.problem(404, 'NOT_FOUND', 'تیکت پیدا نشد.');
      const b = (await request.json()) as { text: string };
      if (!b.text.trim() || b.text.length > 2000) return d.problem(400, 'VALIDATION', 'متن پاسخ معتبر نیست.');
      t.messages = [
        ...(t.messages ?? []),
        {
          id: `${t.id}m${(t.messages?.length ?? 0) + 1}`,
          author: 'support',
          authorName: g.me.name,
          text: b.text,
          createdAt: new Date().toISOString(),
        },
      ];
      t.status = 'ANSWERED';
      d.logAudit(g.me, 'TICKET_REPLIED', { id: t.id, name: t.number }, '—', 'پاسخ داده شد', '', 'ticket');
      return HttpResponse.json(t, { status: 201 });
    }),
    http.post(p('/support/tickets/:id/notes'), async ({ params, request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const t = tickets.find((x) => x.id === params.id);
      if (!t) return d.problem(404, 'NOT_FOUND', 'تیکت پیدا نشد.');
      const b = (await request.json()) as { text: string };
      t.messages = [
        ...(t.messages ?? []),
        {
          id: `${t.id}n${(t.messages?.length ?? 0) + 1}`,
          author: 'note',
          authorName: g.me.name,
          text: b.text,
          createdAt: new Date().toISOString(),
        },
      ];
      return new HttpResponse(null, { status: 201 });
    }),
    http.post(p('/support/tickets/:id/archive'), async ({ params, request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const t = tickets.find((x) => x.id === params.id);
      if (!t) return d.problem(404, 'NOT_FOUND', 'تیکت پیدا نشد.');
      const b = (await request.json()) as { archived: boolean };
      t.archived = b.archived;
      d.logAudit(
        g.me,
        'TICKET_ARCHIVED',
        { id: t.id, name: t.number },
        b.archived ? 'فعال' : 'بایگانی',
        b.archived ? 'بایگانی' : 'فعال',
        '',
        'ticket',
      );
      return new HttpResponse(null, { status: 204 });
    }),
  ];
}
