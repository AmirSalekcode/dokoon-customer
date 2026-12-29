import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';

/**
 * Payments mock (KAN-220, mock builds and tests only). Every state, action, mismatch and amount below is what
 * the server would send; the panel only shows them. The card is bank + masked number only — a full number never
 * exists here, as in the real API.
 */
type Payment = components['schemas']['Payment'];
type Detail = components['schemas']['PaymentDetail'];
type Me = components['schemas']['AdminMe'];
type Problem = (status: number, code: string, message: string) => Response;
type Row = Detail & { cityId: string };

export interface PaymentDeps {
  signedIn: () => Me | null;
  checkConfirm: (b: { reason?: string; password?: string }) => Response | null;
  problem: Problem;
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

const NOW = Date.parse('2026-12-20T09:30:00Z');
const at = (minAgo: number) => new Date(NOW - minAgo * 60_000).toISOString();
const GATEWAY = 'درگاه اصلی';

function seed(): Row[] {
  const base = {
    cityId: 'shahreza',
    orderId: null,
    orderNumber: null,
    mismatch: null,
    bank: 'سامان',
    cardMasked: '6219 86•• •••• 1102',
    amount: 550_000,
    refundedAmount: 0,
    refundableAmount: 550_000,
    gatewayName: GATEWAY,
    gatewayRef: null,
    gatewayStatusText: null,
    actions: [] as Payment['actions'],
    canPartialRefund: true,
    verifiedAt: null,
    orderSentAt: null,
    trail: [] as Detail['trail'],
    refunds: [] as Detail['refunds'],
  } satisfies Omit<Row, 'id' | 'state' | 'createdAt'>;
  const row = (o: Partial<Row> & Pick<Row, 'id' | 'state' | 'createdAt'>): Row => ({ ...base, ...o });
  return [
    row({
      id: 'P-1041',
      state: 'PENDING',
      orderId: 'o1',
      orderNumber: '1041',
      createdAt: at(8),
      gatewayRef: 'ZB-884101',
      gatewayStatusText: 'درگاه هنوز پاسخ نداده',
      refundableAmount: 0,
      actions: ['INQUIRY'],
      trail: [{ at: at(8), text: 'مشتری وارد صفحه‌ی بانک شد' }],
    }),
    row({
      id: 'P-1042',
      state: 'SUCCESS',
      orderId: 'o2',
      orderNumber: '1042',
      createdAt: at(300),
      gatewayRef: 'ZB-884102',
      gatewayStatusText: 'موفق',
      actions: ['REFUND'],
      verifiedAt: at(299),
      orderSentAt: at(299),
      trail: [
        { at: at(300), text: 'مشتری وارد صفحه‌ی بانک شد' },
        { at: at(299), text: 'درگاه پرداخت را تأیید کرد' },
        { at: at(299), text: 'سفارش برای رستوران ارسال شد' },
      ],
    }),
    row({
      id: 'P-1043',
      state: 'SUCCESS',
      orderId: 'o3',
      orderNumber: '1043',
      createdAt: at(1500),
      bank: 'ملت',
      cardMasked: '6104 33•• •••• 4471',
      gatewayRef: 'ZB-884103',
      gatewayStatusText: 'موفق',
      mismatch: { type: 'VERIFIED_WITHOUT_SETTLEMENT', status: 'OPEN' },
      actions: ['INQUIRY', 'REFUND'],
      verifiedAt: at(1499),
      orderSentAt: at(1499),
      trail: [
        { at: at(1500), text: 'درگاه پرداخت را تأیید کرد' },
        { at: at(60), text: 'مغایرت‌گیری روزانه: تسویه‌ی درگاه نرسیده' },
      ],
    }),
    row({
      id: 'P-1044',
      state: 'CHARGED_UNVERIFIED',
      orderId: 'o4',
      orderNumber: '1044',
      createdAt: at(26),
      gatewayRef: 'ZB-884104',
      gatewayStatusText: 'برگشت از بانک: موفق؛ استعلام بدون پاسخ',
      actions: ['INQUIRY', 'REFUND'],
      trail: [
        { at: at(26), text: 'برگشت از بانک: موفق' },
        { at: at(25), text: 'استعلام ۱ از درگاه: بدون پاسخ' },
      ],
    }),
    row({
      id: 'P-1045',
      state: 'FAILED',
      createdAt: at(700),
      bank: 'ملی',
      cardMasked: '6037 99•• •••• 0815',
      gatewayRef: 'ZB-884105',
      gatewayStatusText: 'ناموفق',
      refundableAmount: 0,
      trail: [{ at: at(700), text: 'درگاه: ناموفق؛ پولی کسر نشد' }],
    }),
    row({
      id: 'P-2001',
      state: 'SUCCESS',
      createdAt: at(900),
      amount: 285_000,
      refundableAmount: 285_000,
      gatewayRef: 'ZB-884201',
      gatewayStatusText: 'موفق',
      mismatch: { type: 'CHARGED_WITHOUT_ORDER', status: 'OPEN' },
      actions: ['REFUND'],
      verifiedAt: at(899),
      trail: [
        { at: at(899), text: 'درگاه پرداخت را تأیید کرد' },
        { at: at(898), text: 'سفارشی برای این پرداخت ثبت نشد' },
      ],
    }),
    row({
      id: 'P-1046B',
      state: 'SUCCESS',
      orderId: 'o5',
      orderNumber: '1045',
      createdAt: at(130),
      amount: 500_000,
      refundableAmount: 500_000,
      gatewayRef: 'ZB-884106B',
      gatewayStatusText: 'موفق',
      mismatch: { type: 'DUPLICATE', status: 'OPEN' },
      actions: ['REFUND'],
      verifiedAt: at(129),
      trail: [{ at: at(129), text: 'پرداخت دوم برای همین سفارش تأیید شد' }],
    }),
    row({
      id: 'P-1047',
      state: 'REFUND_PENDING',
      orderId: 'o6',
      orderNumber: '1046',
      createdAt: at(2000),
      gatewayRef: 'ZB-884107',
      gatewayStatusText: 'بازپرداخت به همان کارت درخواست شد',
      refundableAmount: 0,
      refundedAmount: 550_000,
      verifiedAt: at(1999),
      orderSentAt: at(1999),
      refunds: [{ id: 'R1', amount: 550_000, state: 'PENDING', createdAt: at(150), payer: 'LOGHMECHI' }],
      trail: [{ at: at(150), text: 'بازپرداخت ۵۵۰٬۰۰۰ تومان به همان کارت ثبت شد' }],
    }),
    row({
      id: 'P-1048',
      state: 'REFUNDED',
      orderId: 'o7',
      orderNumber: '1047',
      createdAt: at(4000),
      gatewayRef: 'ZB-884108',
      gatewayStatusText: 'برگشت وجه تأیید شد',
      refundableAmount: 0,
      refundedAmount: 550_000,
      verifiedAt: at(3999),
      orderSentAt: at(3999),
      refunds: [{ id: 'R0', amount: 550_000, state: 'DONE', createdAt: at(3000), payer: 'RESTAURANT' }],
      trail: [{ at: at(3000), text: 'برگشت وجه به کارت تأیید شد' }],
    }),
    row({
      id: 'P-1050',
      state: 'CASH',
      orderId: 'a1',
      orderNumber: '2000',
      createdAt: at(500),
      amount: 330_000,
      refundableAmount: 330_000,
      bank: null,
      cardMasked: null,
      gatewayName: null,
      gatewayRef: null,
      gatewayStatusText: null,
      actions: ['REFUND'],
      canPartialRefund: true,
      orderSentAt: at(500),
      trail: [{ at: at(500), text: 'پرداخت نقدی هنگام تحویل' }],
    }),
    row({
      id: 'P-3001',
      cityId: 'nain',
      state: 'SUCCESS',
      orderId: 'a2',
      orderNumber: '1999',
      createdAt: at(800),
      amount: 410_000,
      refundableAmount: 410_000,
      canPartialRefund: false,
      bank: 'پاسارگاد',
      cardMasked: '5022 29•• •••• 3390',
      gatewayRef: 'ZB-884301',
      gatewayStatusText: 'موفق',
      actions: ['REFUND'],
      verifiedAt: at(799),
      orderSentAt: at(799),
      trail: [{ at: at(799), text: 'درگاه پرداخت را تأیید کرد' }],
    }),
  ];
}

let payments = seed();
const answers = new Map<string, object>();
export const inquiryMock = { calls: 0, delayMs: 0 };
export const refundMock = { calls: 0 };
export const mockPayments = () => payments;
export function resetPaymentsMock() {
  payments = seed();
  answers.clear();
  inquiryMock.calls = 0;
  inquiryMock.delayMs = 0;
  refundMock.calls = 0;
}

const strip = ({ cityId, trail, refunds, verifiedAt, orderSentAt, ...p }: Row): Payment => (
  void cityId,
  void trail,
  void refunds,
  void verifiedAt,
  void orderSentAt,
  p
);
const detail = ({ cityId, ...d }: Row): Detail => (void cityId, d);

const VIEW: Record<string, (p: Row) => boolean> = {
  NEEDS_ACTION: (p) =>
    p.state === 'PENDING' ||
    p.state === 'CHARGED_UNVERIFIED' ||
    (p.mismatch !== null && p.mismatch.status !== 'RESOLVED'),
  REFUNDS: (p) => p.state === 'REFUND_PENDING' || p.state === 'REFUNDED',
  SUCCESS: (p) => p.state === 'SUCCESS',
  FAILED: (p) => p.state === 'FAILED',
  CASH: (p) => p.state === 'CASH',
};

export function makePaymentHandlers(d: PaymentDeps) {
  const p = (path: string) => `*/v1/admin${path}`;
  const gate = (cityId?: string | null) => {
    const me = d.signedIn();
    if (!me) return { res: d.problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.') };
    return { me, city: me.role === 'city' ? (me.city?.id ?? null) : (cityId ?? null) };
  };
  const find = (id: unknown, city: string | null) =>
    payments.find((x) => x.id === id && (!city || x.cityId === city));
  const refund = async (request: Request, pick: (g: { city: string | null }) => Row | undefined) => {
    const g = gate();
    if ('res' in g) return g.res;
    const row = pick(g);
    if (!row) return d.problem(404, 'NOT_FOUND', 'پرداخت پیدا نشد.');
    const b = (await request.json()) as {
      amount: number;
      payer: 'RESTAURANT' | 'LOGHMECHI';
      reasonCode: string;
      reason?: string;
      password?: string;
    };
    const bad = d.checkConfirm(b);
    if (bad) return bad;
    const key = request.headers.get('Idempotency-Key') ?? '';
    if (key && answers.has(`refund:${row.id}:${key}`))
      return HttpResponse.json(answers.get(`refund:${row.id}:${key}`), { status: 201 });
    if (!row.actions.includes('REFUND'))
      return d.problem(409, 'NOT_REFUNDABLE', 'این پرداخت قابل بازپرداخت نیست.');
    if (!Number.isInteger(b.amount) || b.amount < 1 || b.amount > row.refundableAmount)
      return d.problem(409, 'REFUND_EXCEEDS', 'مبلغ از مقدار قابل بازپرداخت بیشتر است.');
    if (!row.canPartialRefund && b.amount < row.refundableAmount)
      return d.problem(409, 'GATEWAY_NO_PARTIAL', 'این درگاه بازپرداخت جزئی را پشتیبانی نمی‌کند.');
    refundMock.calls += 1;
    const before = row.state;
    const iso = new Date(NOW).toISOString();
    let result: object;
    if (row.state === 'CASH') {
      result = {
        method: 'PERSONAL_CODE',
        amount: b.amount,
        payer: b.payer,
        personalCode: {
          code: `DK-${row.id.slice(-4)}-${refundMock.calls}`,
          amount: b.amount,
          expiresAt: iso,
        },
      };
      row.refundedAmount += b.amount;
      row.refundableAmount -= b.amount;
    } else {
      row.refundedAmount += b.amount;
      row.refundableAmount -= b.amount;
      row.refunds = [
        ...row.refunds,
        {
          id: `R${row.refunds.length + 1}`,
          amount: b.amount,
          state: 'PENDING',
          createdAt: iso,
          payer: b.payer,
        },
      ];
      row.trail = [
        ...row.trail,
        { at: iso, text: `بازپرداخت ${b.amount.toLocaleString('fa-IR')} تومان به همان کارت ثبت شد` },
      ];
      if (row.refundableAmount === 0) {
        row.state = 'REFUND_PENDING';
        row.actions = row.actions.filter((a) => a !== 'REFUND');
      }
      if (row.mismatch && row.mismatch.type !== 'VERIFIED_WITHOUT_SETTLEMENT')
        row.mismatch = { ...row.mismatch, status: 'RESOLVED' };
      result = { method: 'CARD', amount: b.amount, payer: b.payer };
    }
    d.logAudit(
      g.me,
      'PAYMENT_REFUND',
      { id: row.id, name: `پرداخت ${row.id}` },
      before,
      `${b.amount}`,
      b.reason ?? '',
      'payment',
    );
    if (key) answers.set(`refund:${row.id}:${key}`, result);
    return HttpResponse.json(result, { status: 201 });
  };
  return [
    http.get(p('/payments'), ({ request }) => {
      const q = new URL(request.url).searchParams;
      const g = gate(q.get('cityId'));
      if ('res' in g) return g.res;
      const view = q.get('view');
      const mismatch = q.get('mismatch');
      const text = (q.get('q') ?? '').trim();
      const rows = payments
        .filter((x) => !g.city || x.cityId === g.city)
        .filter((x) => !view || VIEW[view]?.(x))
        .filter((x) => !mismatch || (x.mismatch && (mismatch === 'ANY' || x.mismatch.type === mismatch)))
        .filter(
          (x) =>
            !text ||
            x.orderNumber?.includes(text) ||
            x.gatewayRef?.toLowerCase().includes(text.toLowerCase()),
        );
      const page = Math.max(1, Number(q.get('page')) || 1);
      const pageSize = Math.min(100, Math.max(1, Number(q.get('pageSize')) || 20));
      return HttpResponse.json({
        page,
        pageSize,
        total: rows.length,
        items: rows.slice((page - 1) * pageSize, page * pageSize).map(strip),
      });
    }),
    http.get(p('/payments/:id'), ({ params, request }) => {
      const g = gate(new URL(request.url).searchParams.get('cityId'));
      if ('res' in g) return g.res;
      const row = find(params.id, g.city);
      return row ? HttpResponse.json(detail(row)) : d.problem(404, 'NOT_FOUND', 'پرداخت پیدا نشد.');
    }),
    http.post(p('/payments/:id/inquiry'), async ({ params, request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const row = find(params.id, g.city);
      if (!row) return d.problem(404, 'NOT_FOUND', 'پرداخت پیدا نشد.');
      if (inquiryMock.delayMs) await new Promise((r) => setTimeout(r, inquiryMock.delayMs));
      const key = request.headers.get('Idempotency-Key') ?? '';
      if (key && answers.has(`${row.id}:${key}`)) return HttpResponse.json(answers.get(`${row.id}:${key}`));
      if (!row.actions.includes('INQUIRY'))
        return d.problem(409, 'NOT_INQUIRABLE', 'برای این پرداخت استعلام لازم نیست.');
      inquiryMock.calls += 1;
      const before = row.state;
      if (row.state === 'SUCCESS') {
        // Already verified (a settlement mismatch): the gateway only confirms; nothing changes.
        d.logAudit(
          g.me,
          'PAYMENT_INQUIRY',
          { id: row.id, name: `پرداخت ${row.id}` },
          before,
          before,
          '',
          'payment',
        );
        const body = {
          answered: true,
          message: 'درگاه پرداخت را تأیید کرد؛ تسویه‌ی درگاه هنوز نرسیده است.',
          payment: detail(row),
        };
        if (key) answers.set(`${row.id}:${key}`, body);
        return HttpResponse.json(body);
      }
      const tries = row.trail.filter((t) => t.text.startsWith('استعلام')).length + 1;
      // The gateway answers on the second try for a pending payment and at once for a charged one.
      const answered = row.state !== 'PENDING' || tries >= 2;
      if (answered) {
        row.state = 'SUCCESS';
        row.verifiedAt = new Date(NOW).toISOString();
        row.orderSentAt = row.verifiedAt;
        row.refundableAmount = row.amount;
        row.gatewayStatusText = 'موفق (با استعلام تأیید شد)';
        row.actions = ['REFUND'];
        row.trail = [
          ...row.trail,
          { at: row.verifiedAt, text: 'استعلام از درگاه: موفق' },
          { at: row.verifiedAt, text: 'سفارش برای رستوران ارسال شد' },
        ];
      } else {
        row.trail = [
          ...row.trail,
          { at: new Date(NOW).toISOString(), text: `استعلام ${tries} از درگاه: بدون پاسخ` },
        ];
      }
      d.logAudit(
        g.me,
        'PAYMENT_INQUIRY',
        { id: row.id, name: `پرداخت ${row.id}` },
        before,
        row.state,
        '',
        'payment',
      );
      const body = {
        answered,
        message: answered
          ? 'درگاه تأیید کرد؛ سفارش برای رستوران ارسال شد.'
          : 'درگاه هنوز پاسخ نداده؛ کمی بعد دوباره امتحان کنید.',
        payment: detail(row),
      };
      if (key) answers.set(`${row.id}:${key}`, body);
      return HttpResponse.json(body);
    }),
    http.post(p('/payments/:id/refunds'), ({ params, request }) =>
      refund(request, (g) => find(params.id, g.city)),
    ),
    http.post(p('/orders/:id/refunds'), ({ params, request }) =>
      refund(request, (g) =>
        payments.find((x) => x.orderId === params.id && (!g.city || x.cityId === g.city)),
      ),
    ),
  ];
}
