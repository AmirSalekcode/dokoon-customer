import { http, HttpResponse, type HttpResponseResolver } from 'msw';

/**
 * Shared support-ticket "server" for the customer, restaurant and courier mocks (D-212, contract note 66).
 * Mock/demo builds and tests only. One factory per app: the paths differ by prefix (`''`, `/r`, `/c`), the
 * rules are the server's (ticket access by owner → 404, reason/attachment checks → 422, rate limit → 429,
 * a message after ANSWERED → IN_REVIEW, priority set by the server, Idempotency-Key replays the first result).
 * Every value support admins change (phones, hours, grace minutes, upload limits, reasons) is mock SERVER
 * data here, never a client default (D-221).
 */
export type RequesterRole = 'CUSTOMER' | 'RESTAURANT' | 'COURIER';
export type TicketStatus = 'SUBMITTED' | 'IN_REVIEW' | 'ANSWERED';

export interface TicketReasonData {
  code: string;
  label: string;
  orderRequired?: boolean;
}
export interface AttachmentRules {
  maxCount: number;
  maxBytes: number;
  types: string[];
}
export interface SupportHoursData {
  days: { day: number; ranges: { from: string; to: string }[] }[];
  timezone: string;
  holidays: string[];
}
export interface SupportSettingsData {
  phone: string | null;
  restaurantPriorityPhone?: string | null;
  workingHours: SupportHoursData | null;
  isOpenNow: boolean | null;
  nextOpenAt: string | null;
  activeOrderGraceMinutes: number;
  attachments: AttachmentRules;
}
export interface TicketMessageData {
  id: string;
  author: 'me' | 'support';
  text: string;
  attachments: { id: string; url: string; mime?: string; bytes?: number }[];
  createdAt: string;
}
export interface TicketData {
  id: string;
  number: string;
  requesterRole: RequesterRole;
  orderId: string | null;
  orderNumber: string | null;
  reasonCode: string;
  reasonLabel: string;
  status: TicketStatus;
  priority: 'ACTIVE_ORDER' | 'NORMAL';
  lastMessagePreview: string;
  unread: boolean;
  createdAt: string;
  updatedAt: string;
  messages: TicketMessageData[];
  /** Customer only: a cash-order refund as a personal code (D-218). */
  refundCode?: Record<string, unknown> | null;
}
export interface StoredTicket {
  /** Who may read it (the requester); anyone else gets 404. */
  owner: string;
  ticket: TicketData;
}

/** Weekly answering hours of the sample support line (admin data, KAN-244). Day 0 = Saturday. */
export const SAMPLE_HOURS: SupportHoursData = {
  days: Array.from({ length: 7 }, (_, day) => ({ day, ranges: [{ from: '09:00', to: '23:00' }] })),
  timezone: 'Asia/Tehran',
  holidays: [],
};
/** [پیش‌فرض] attachment rules (D-222) as the mock server sends them. */
export const SAMPLE_ATTACHMENTS: AttachmentRules = {
  maxCount: 3,
  maxBytes: 5 * 1024 * 1024,
  types: ['image/jpeg', 'image/png', 'image/webp'],
};

function readJson(key: string): Record<string, unknown> {
  try {
    return JSON.parse(globalThis.localStorage?.getItem(key) ?? '{}') as Record<string, unknown>;
  } catch {
    return {};
  }
}

/** Tehran wall-clock (UTC+03:30, no DST since 2022) as Saturday-based day + HH:MM. */
function tehranNow(now: number): { day: number; hm: string } {
  const t = new Date(now + 3.5 * 3_600_000);
  return {
    day: (t.getUTCDay() + 1) % 7,
    hm: `${String(t.getUTCHours()).padStart(2, '0')}:${String(t.getUTCMinutes()).padStart(2, '0')}`,
  };
}

/**
 * Support settings as the server would send them: the sample line, then the dev override
 * (localStorage `overrideKey`, JSON, e.g. `{"phone":null,"workingHours":null}`) so the null states can be
 * seen without a backend. isOpenNow/nextOpenAt follow the hours (null when no hours are set).
 */
export function supportSettings(
  base: Omit<SupportSettingsData, 'isOpenNow' | 'nextOpenAt'>,
  overrideKey: string,
  now = Date.now(),
): SupportSettingsData {
  const s = { ...base, ...readJson(overrideKey) } as SupportSettingsData;
  if (!s.workingHours) return { ...s, workingHours: null, isOpenNow: null, nextOpenAt: null };
  const { day, hm } = tehranNow(now);
  const today = s.workingHours.days.find((d) => d.day === day);
  const open = !!today?.ranges.some((r) => r.from <= hm && hm < r.to);
  return { ...s, isOpenNow: open, nextOpenAt: open ? null : nextOpening(s.workingHours, now) };
}

function nextOpening(hours: SupportHoursData, now: number): string | null {
  for (let i = 0; i < 8; i++) {
    const at = now + i * 86_400_000;
    const { day, hm } = tehranNow(at);
    const ranges = hours.days.find((d) => d.day === day)?.ranges ?? [];
    const next = ranges.map((r) => r.from).find((from) => i > 0 || from > hm);
    if (next) {
      const [h, m] = next.split(':').map(Number);
      const local = new Date(at + 3.5 * 3_600_000);
      local.setUTCHours(h, m, 0, 0);
      return new Date(local.getTime() - 3.5 * 3_600_000).toISOString();
    }
  }
  return null;
}

type Ctx = Parameters<HttpResponseResolver>[0];
export interface SupportMockOptions {
  /** Path prefix: '' (customer), '/r' (restaurant), '/c' (courier). */
  prefix: string;
  role: RequesterRole;
  reasons: () => TicketReasonData[];
  attachments: () => AttachmentRules;
  /** The caller; null → 401. */
  owner: (ctx: Ctx) => string | null;
  /** The caller's order (null = not theirs → 404 ORDER_NOT_FOUND); `active` sets the priority. */
  order: (owner: string, orderId: string) => { number: string; active: boolean } | null;
  seed: (now: number) => StoredTicket[];
  /** Where a 429 carries retryAfterSec: the customer contract uses `details`, the others the top level. */
  retryAfterIn: 'details' | 'top';
}

/** At most this many writes (tickets + messages) per owner inside the window (server rate limit). */
export const TICKET_RATE = { max: 5, windowMs: 10 * 60_000 };
const PAGE = 20;

export function createSupportMock(o: SupportMockOptions) {
  const fresh = (now = Date.now()) => ({
    tickets: o.seed(now),
    seq: 0,
    writes: {} as Record<string, number[]>,
    idempotent: {} as Record<string, string>,
  });
  let store = fresh();

  const p = (path: string) => `*/v1${o.prefix}${path}`;
  const fail = (status: number, code: string, message: string, extra: Record<string, unknown> = {}) =>
    HttpResponse.json({ code, message, ...extra }, { status });
  const preview = (t: TicketData) => t.messages[t.messages.length - 1]?.text.slice(0, 80) ?? '';
  const summary = (t: TicketData) => {
    const { messages: _m, refundCode: _r, ...rest } = t;
    return rest;
  };
  const detail = (t: TicketData) => {
    const { refundCode, ...rest } = t;
    return refundCode === undefined ? rest : { ...rest, refundCode };
  };
  const mine = (owner: string, id: string) =>
    store.tickets.find((s) => s.owner === owner && s.ticket.id === id)?.ticket ?? null;

  function limited(owner: string, now: number) {
    const recent = (store.writes[owner] ?? []).filter((t) => now - t < TICKET_RATE.windowMs);
    store.writes[owner] = recent;
    if (recent.length < TICKET_RATE.max) return null;
    const retryAfterSec = Math.ceil((recent[0] + TICKET_RATE.windowMs - now) / 1000);
    const message = 'درخواست‌های شما زیاد است؛ کمی بعد دوباره تلاش کنید';
    return o.retryAfterIn === 'details'
      ? fail(429, 'RATE_LIMITED', message, { details: { retryAfterSec } })
      : fail(429, 'RATE_LIMITED', message, { retryAfterSec });
  }

  /** Text + attachment rules of TicketMessageInput (422 VALIDATION / ATTACHMENT_INVALID). */
  function message(body: Record<string, unknown>, now: number): TicketMessageData | Response {
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text || text.length > 1000) return fail(422, 'VALIDATION', 'متن پیام را بنویسید (حداکثر ۱۰۰۰ حرف)');
    const ids = body.attachmentIds === undefined ? [] : body.attachmentIds;
    const rules = o.attachments();
    if (
      !Array.isArray(ids) ||
      ids.length > rules.maxCount ||
      new Set(ids).size !== ids.length ||
      // Uploads of this mock are `up<n>` (POST /uploads purpose=ticket); anything else is not the caller's.
      ids.some((id) => typeof id !== 'string' || !/^up\d+$/.test(id))
    )
      return fail(422, 'ATTACHMENT_INVALID', `حداکثر ${rules.maxCount} عکس از همین دستگاه می‌توانید بفرستید`);
    store.seq += 1;
    return {
      id: `m-${o.role[0].toLowerCase()}${store.seq}`,
      author: 'me',
      text,
      attachments: (ids as string[]).map((id) => ({ id, url: `https://cdn.example/uploads/${id}` })),
      createdAt: new Date(now).toISOString(),
    };
  }

  const replay = (owner: string, request: Request) => {
    const key = request.headers.get('Idempotency-Key');
    const id = key ? store.idempotent[`${owner}:${key}`] : undefined;
    const t = id ? mine(owner, id) : null;
    return { key, done: t ? HttpResponse.json(detail(t), { status: 201 }) : null };
  };

  const withOwner =
    (resolver: (ctx: Ctx, owner: string) => Response | Promise<Response>) =>
    async (ctx: Ctx): Promise<Response> => {
      const owner = o.owner(ctx);
      return owner ? resolver(ctx, owner) : fail(401, 'UNAUTHORIZED', 'وارد شوید');
    };
  const body = async (request: Request) =>
    (await request.json().catch(() => ({}))) as Record<string, unknown>;

  const handlers = [
    http.get(
      p('/support/reasons'),
      withOwner(() => HttpResponse.json(o.reasons())),
    ),
    http.get(
      p('/support/tickets'),
      withOwner(({ request }, owner) => {
        const cursor = Number(new URL(request.url).searchParams.get('cursor') ?? 0) || 0;
        const all = store.tickets
          .filter((s) => s.owner === owner)
          .map((s) => s.ticket)
          .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
        const next = cursor + PAGE;
        return HttpResponse.json({
          items: all.slice(cursor, next).map(summary),
          nextCursor: next < all.length ? String(next) : null,
        });
      }),
    ),
    http.post(
      p('/support/tickets'),
      withOwner(async ({ request }, owner) => {
        const now = Date.now();
        const again = replay(owner, request);
        if (again.done) return again.done;
        const b = await body(request);
        const reason = o.reasons().find((r) => r.code === b.reasonCode);
        if (!reason) return fail(422, 'REASON_INVALID', 'موضوع را انتخاب کنید');
        const orderId = typeof b.orderId === 'string' && b.orderId ? b.orderId : null;
        if (reason.orderRequired && !orderId)
          return fail(422, 'REASON_INVALID', 'این موضوع فقط از داخل سفارش است');
        const order = orderId ? o.order(owner, orderId) : null;
        if (orderId && !order) return fail(404, 'ORDER_NOT_FOUND', 'سفارش پیدا نشد');
        const msg = message(b, now);
        if (msg instanceof Response) return msg;
        const busy = limited(owner, now);
        if (busy) return busy;
        store.writes[owner].push(now);
        store.seq += 1;
        const at = new Date(now).toISOString();
        const ticket: TicketData = {
          id: `tk-${o.role[0].toLowerCase()}${store.seq}`,
          number: String(5100 + store.seq),
          requesterRole: o.role,
          orderId,
          orderNumber: order?.number ?? null,
          reasonCode: reason.code,
          reasonLabel: reason.label,
          status: 'SUBMITTED',
          priority: order?.active ? 'ACTIVE_ORDER' : 'NORMAL',
          lastMessagePreview: '',
          unread: false,
          createdAt: at,
          updatedAt: at,
          messages: [msg],
        };
        ticket.lastMessagePreview = preview(ticket);
        store.tickets.unshift({ owner, ticket });
        if (again.key) store.idempotent[`${owner}:${again.key}`] = ticket.id;
        return HttpResponse.json(detail(ticket), { status: 201 });
      }),
    ),
    http.get(
      p('/support/tickets/:id'),
      withOwner(({ params }, owner) => {
        const t = mine(owner, String(params.id));
        if (!t) return fail(404, 'NOT_FOUND', 'تیکت پیدا نشد');
        t.unread = false;
        return HttpResponse.json(detail(t));
      }),
    ),
    http.post(
      p('/support/tickets/:id/messages'),
      withOwner(async ({ params, request }, owner) => {
        const now = Date.now();
        const t = mine(owner, String(params.id));
        if (!t) return fail(404, 'NOT_FOUND', 'تیکت پیدا نشد');
        const key = request.headers.get('Idempotency-Key');
        const seen = key ? store.idempotent[`${owner}:${t.id}:${key}`] : undefined;
        if (seen) return HttpResponse.json(detail(t), { status: 201 });
        const msg = message(await body(request), now);
        if (msg instanceof Response) return msg;
        const busy = limited(owner, now);
        if (busy) return busy;
        store.writes[owner].push(now);
        t.messages.push(msg);
        if (t.status === 'ANSWERED') t.status = 'IN_REVIEW';
        t.updatedAt = msg.createdAt;
        t.lastMessagePreview = preview(t);
        if (key) store.idempotent[`${owner}:${t.id}:${key}`] = msg.id;
        return HttpResponse.json(detail(t), { status: 201 });
      }),
    ),
  ];

  return {
    handlers,
    reset: () => {
      store = fresh();
    },
    /** Demo/tests: support answers a ticket (the server does this from the admin inbox). */
    answer(id: string, text: string, now = Date.now()) {
      const s = store.tickets.find((x) => x.ticket.id === id);
      if (!s) return null;
      store.seq += 1;
      const at = new Date(now).toISOString();
      s.ticket.messages.push({
        id: `m-s${store.seq}`,
        author: 'support',
        text,
        attachments: [],
        createdAt: at,
      });
      Object.assign(s.ticket, { status: 'ANSWERED', unread: true, updatedAt: at });
      s.ticket.lastMessagePreview = preview(s.ticket);
      return s.ticket;
    },
  };
}

/** Builds a seeded ticket (one user message, optionally a support reply). */
export function seedTicket(
  owner: string,
  t: Omit<TicketData, 'messages' | 'lastMessagePreview' | 'unread' | 'updatedAt' | 'status'> & {
    text: string;
    reply?: string;
    minutesAgo: number;
    now: number;
  },
): StoredTicket {
  const { text, reply, minutesAgo, now, ...rest } = t;
  const at = (m: number) => new Date(now - m * 60_000).toISOString();
  const messages: TicketMessageData[] = [
    { id: `${t.id}-m1`, author: 'me', text, attachments: [], createdAt: at(minutesAgo) },
    ...(reply
      ? [
          {
            id: `${t.id}-m2`,
            author: 'support' as const,
            text: reply,
            attachments: [],
            createdAt: at(minutesAgo - 20),
          },
        ]
      : []),
  ];
  const last = messages[messages.length - 1];
  return {
    owner,
    ticket: {
      ...rest,
      status: reply ? 'ANSWERED' : 'SUBMITTED',
      unread: !!reply,
      lastMessagePreview: last.text.slice(0, 80),
      updatedAt: last.createdAt,
      messages,
    },
  };
}

/** The owner id the seeded "someone else's ticket" belongs to (ticket access → 404). */
export const OTHER_OWNER = '__someone-else__';
