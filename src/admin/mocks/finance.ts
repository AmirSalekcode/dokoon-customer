import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';
import { BRAND } from '@/brand';
import { closedPeriods } from '@/lib/settlementPeriods';

/**
 * Settlements mock (KAN-228, mock builds and tests only). Every number below is what the server would send; the
 * panel only shows them (D-204/D-205: money is computed on the server). Full Sheba numbers stay in this module
 * and leave it only through the audited `/copy` call.
 */
type Settlement = components['schemas']['Settlement'];
type Debt = components['schemas']['RestaurantDebt'];
type Me = components['schemas']['AdminMe'];
type Problem = (status: number, code: string, message: string) => Response;

export interface FinanceDeps {
  signedIn: () => Me | null;
  problem: Problem;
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

const holder = { holderName: 'حسین کریمی', bank: 'بانک ملی' };
function seedSettlements(): Settlement[] {
  const rest = (o: Partial<Settlement> & Pick<Settlement, 'id' | 'name' | 'cityId' | 'status' | 'net'>) =>
    ({
      kind: 'RESTAURANT',
      period: 'هفته‌ی اول دی',
      onlineSales: 0,
      cashSales: 0,
      commission: 0,
      loghmechiCourierFee: 0,
      ownDiscount: 0,
      cashHeld: 0,
      previousBalance: 0,
      debtOffset: 0,
      carried: 0,
      reversedAmount: 0,
      paidAt: null,
      ...holder,
      shebaMasked: 'IR62••••••••••••••••••••12',
      ...o,
    }) satisfies Settlement;
  const cour = (o: Partial<Settlement> & Pick<Settlement, 'id' | 'name' | 'cityId' | 'status' | 'net'>) =>
    ({
      kind: 'COURIER',
      period: 'هفته‌ی اول دی',
      earned: 0,
      cashInHand: 0,
      previousBalance: 0,
      paidAt: null,
      holderName: 'علی رضایی',
      bank: 'بانک ملت',
      shebaMasked: 'IR38••••••••••••••••••••47',
      ...o,
    }) satisfies Settlement;
  return [
    rest({
      id: 's1',
      name: 'رستوران سنتی شهرضا',
      cityId: 'shahreza',
      status: 'PENDING',
      onlineSales: 4_200_000,
      cashSales: 1_500_000,
      restaurantId: 'r1',
      bankCopyBlockedReason: null,
      commission: 684_000,
      loghmechiCourierFee: 150_000,
      ownDiscount: 100_000,
      cashHeld: 300_000,
      previousBalance: 0,
      debtOffset: 66_000,
      net: 4_000_000,
      reversedAmount: 55_000,
    }),
    rest({
      id: 's2',
      name: 'پیتزا ناپل',
      cityId: 'shahreza',
      status: 'DEBTOR',
      onlineSales: 100_000,
      cashSales: 2_000_000,
      commission: 252_000,
      cashHeld: 1_900_000,
      previousBalance: -300_000,
      net: -1_050_000,
      carried: 1_050_000,
    }),
    rest({
      id: 's3',
      name: 'کبابی نائین',
      cityId: 'nain',
      status: 'PAID',
      onlineSales: 900_000,
      commission: 108_000,
      net: 792_000,
      paidAt: '2026-12-14T09:00:00Z',
    }),
    cour({
      id: 'c1',
      name: 'علی رضایی',
      cityId: 'shahreza',
      status: 'PENDING',
      earned: 820_000,
      cashInHand: 410_000,
      net: 410_000,
    }),
    cour({
      id: 'c2',
      name: 'رضا کاظمی',
      cityId: 'shahreza',
      status: 'PAID',
      earned: 500_000,
      net: 500_000,
      paidAt: '2026-12-13T09:00:00Z',
    }),
    cour({
      id: 'c3',
      name: 'امیر نوری',
      cityId: 'nain',
      status: 'PENDING',
      earned: 300_000,
      net: 300_000,
      beneficiaryId: 'k3',
      isFleet: false,
      holderName: '',
      bank: '',
      shebaMasked: null,
      bankCopyBlockedReason: 'NO_VERIFIED_BANK_SNAPSHOT',
    }),
  ];
}
const FULL: Record<string, string> = {
  s1: 'IR620170000000012345678912',
  s2: 'IR620170000000099999999912',
  s3: 'IR620170000000055555555512',
  c1: 'IR380120000000011111111147',
  c2: 'IR380120000000022222222247',
  c3: 'IR380120000000033333333347',
};
function seedDebts(): Debt[] {
  return [
    {
      restaurantId: 'r2',
      name: 'پیتزا ناپل',
      cityId: 'shahreza',
      outstanding: 3_200_000,
      cap: 3_000_000,
      level: 'capped',
      cashDisabled: true,
      lastOffsetAt: '2026-12-10T09:00:00Z',
    },
    {
      restaurantId: 'r1',
      name: 'رستوران سنتی شهرضا',
      cityId: 'shahreza',
      outstanding: 2_500_000,
      cap: 3_000_000,
      level: 'warn',
      cashDisabled: false,
      lastOffsetAt: null,
    },
    {
      restaurantId: 'r4',
      name: 'کبابی نائین',
      cityId: 'nain',
      outstanding: 400_000,
      cap: 3_000_000,
      level: 'ok',
      cashDisabled: false,
      lastOffsetAt: '2026-12-12T09:00:00Z',
    },
  ];
}

type FinanceSettings = components['schemas']['FinanceSettings'];
type Override = components['schemas']['FinanceOverrideRow'];
type Report = components['schemas']['CommissionReport'];
/** The server's initial finance values (live ONLY here and on the server, D-221). */
const seedFinance = (): FinanceSettings => ({
  defaultCommissionRate: 12,
  courierCommissionRate: 12,
  defaultDebtCap: 3_000_000,
  debtWarnPercent: 80,
  ownCourierLimits: { maxFee: 60_000, maxRadiusKm: 6 },
  courierFeeTiers: [
    { upToKm: 2, fee: 30_000 },
    { upToKm: null, fee: 50_000 },
  ],
});
const seedOverrides = (): Override[] => [
  { restaurantId: 'r2', name: 'پیتزا ناپل', cityId: 'shahreza', commissionRate: 10, debtCap: null },
  { restaurantId: 'r4', name: 'کبابی نائین', cityId: 'nain', commissionRate: null, debtCap: 1_500_000 },
];
let financeSettings = seedFinance();
const overrides = seedOverrides();
/** The report rows are the server's numbers for the demo (grossTotal × rate, floored there). */
const reportRows: Report['rows'] = [
  {
    fulfillmentType: 'DELIVERY',
    deliveryProvider: 'LOGHMECHI',
    orders: 120,
    grossTotal: 66_000_000,
    commission: 7_920_000,
    loghmechiCourierFees: 6_000_000,
    refundAdjustments: -120_000,
  },
  {
    fulfillmentType: 'DELIVERY',
    deliveryProvider: 'RESTAURANT',
    orders: 40,
    grossTotal: 22_000_000,
    commission: 2_640_000,
    loghmechiCourierFees: 0,
    refundAdjustments: 0,
  },
  {
    fulfillmentType: 'PICKUP',
    deliveryProvider: null,
    orders: 25,
    grossTotal: 12_500_000,
    commission: 1_500_000,
    loghmechiCourierFees: 0,
    refundAdjustments: 0,
  },
];
/** Report queries that reached the server (tests read the filters). */
export const reportHits: string[] = [];
export const putFinanceHits = { count: 0 };

let settlements = seedSettlements();
let debts = seedDebts();
const paidKeys = new Map<string, string>();
/** Every audited copy: tests read it. */
export const copyLog: { id: string; field: string }[] = [];
/** Payout requests that reached the server (a double submit must count once). */
export const payoutHits = { count: 0 };

export const resetFinanceMock = () => {
  settlements = seedSettlements();
  debts = seedDebts();
  paidKeys.clear();
  copyLog.length = 0;
  payoutHits.count = 0;
  financeSettings = seedFinance();
  reportHits.length = 0;
  putFinanceHits.count = 0;
  gateways = seedGateways();
  gatewayMock.testOk = true;
  gatewayMock.lastBody = null;
};
export const mockSettlements = () => settlements;
export const mockFinanceSettings = () => financeSettings;

const scoped = <T extends { cityId?: string }>(rows: T[], me: Me, cityId: string | null) => {
  const city = me.role === 'city' ? me.city?.id : cityId;
  return rows.filter((r) => !city || r.cityId === city);
};
const page = <T>(rows: T[], q: URLSearchParams) => {
  const pg = Math.max(1, Number(q.get('page')) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(q.get('pageSize')) || 20));
  return { page: pg, pageSize, total: rows.length, items: rows.slice((pg - 1) * pageSize, pg * pageSize) };
};
const rowsFor = (me: Me, q: URLSearchParams, get: (k: string) => string | null) => {
  const kind = get('kind') ?? 'RESTAURANT';
  const status = get('status');
  const text = (get('q') ?? q.get('q') ?? '').trim();
  return scoped(settlements, me, q.get('cityId')).filter(
    (r) => r.kind === kind && (!status || r.status === status) && (!text || r.name.includes(text)),
  );
};

/** Table of the commission report for «خروجی اکسل» (the server's rows, labels per delivery method). */
export function commissionExport(q: URLSearchParams) {
  const label = (r: Report['rows'][number]) =>
    r.fulfillmentType === 'PICKUP'
      ? 'حضوری'
      : r.deliveryProvider === 'RESTAURANT'
        ? 'پیک رستوران'
        : `پیک ${BRAND.name}`;
  return {
    title: 'گزارش کمیسیون',
    truncated: false,
    columns: [
      { key: 'method', label: 'روش تحویل', kind: 'text' as const },
      { key: 'orders', label: 'سفارش', kind: 'number' as const },
      { key: 'grossTotal', label: 'جمع کل (تومان)', kind: 'number' as const },
      { key: 'commission', label: 'کمیسیون (تومان)', kind: 'number' as const },
    ],
    rows: reportRows.map((r) => [label(r), r.orders, r.grossTotal, r.commission]),
    _from: q.get('filters[from]'),
  };
}

/** Table of the settlement list for «خروجی اکسل»: masked Sheba only (called by the shared `/exports/:list` mock). */
export function settlementsExport(me: Me, kind: 'RESTAURANT' | 'COURIER', q: URLSearchParams) {
  const rows = rowsFor(me, q, (k) => (k === 'kind' ? kind : q.get(`filters[${k}]`)));
  const money = (key: string, label: string) => ({ key, label, kind: 'number' as const });
  const text = (key: string, label: string) => ({ key, label, kind: 'text' as const });
  const restaurant = kind === 'RESTAURANT';
  return {
    title: restaurant ? 'تسویه‌ی رستوران‌ها' : 'تسویه‌ی پیک‌ها',
    truncated: false,
    columns: [
      text('name', restaurant ? 'رستوران' : 'پیک'),
      text('status', 'وضعیت'),
      ...(restaurant
        ? [money('commission', 'کمیسیون'), money('cashHeld', 'نقد نزد رستوران')]
        : [money('earned', 'درآمد'), money('cashInHand', 'نقد نزد پیک')]),
      money('net', 'خالص'),
      text('holderName', 'صاحب حساب'),
      text('bank', 'بانک'),
      text('shebaMasked', 'شبا (پوشانده)'),
    ],
    rows: rows.map((r) => [
      r.name,
      r.status,
      ...(restaurant ? [r.commission ?? 0, r.cashHeld ?? 0] : [r.earned ?? 0, r.cashInHand ?? 0]),
      r.net,
      r.holderName,
      r.bank,
      r.shebaMasked,
    ]),
  };
}

type Gateway = components['schemas']['Gateway'];
const PROVIDERS = [
  { id: 'zarinpal', label: 'زرین‌پال' },
  { id: 'zibal', label: 'زیبال' },
  { id: 'idpay', label: 'آیدی‌پی' },
];
function seedGateways(): Gateway[] {
  const base = {
    feePercent: 1,
    tested: true,
    inFlight: 0,
    pendingCount: 0,
    lastTxnAt: null,
    successRate24h: null,
  };
  return [
    {
      ...base,
      id: 'g1',
      name: 'درگاه اصلی',
      provider: 'zarinpal',
      providerLabel: 'زرین‌پال',
      status: 'ACTIVE',
      isDefault: true,
      merchantMasked: '••••••••••3f9a',
      successRate24h: 97,
      pendingCount: 1,
      lastTxnAt: '2026-12-20T09:00:00Z',
    },
    {
      ...base,
      id: 'g2',
      name: 'درگاه پشتیبان',
      provider: 'idpay',
      providerLabel: 'آیدی‌پی',
      status: 'ACTIVE',
      isDefault: false,
      merchantMasked: '••••••••••8c21',
      feePercent: 1.2,
      successRate24h: 99,
      inFlight: 2,
    },
    {
      ...base,
      id: 'g3',
      name: 'درگاه آزمایشی',
      provider: 'zibal',
      providerLabel: 'زیبال',
      status: 'TEST',
      isDefault: false,
      merchantMasked: '••••••••••test',
      feePercent: 0,
      tested: false,
    },
  ];
}
let gateways = seedGateways();
/** What a mock connection test answers, and what the server received (secrets are never kept). */
export const gatewayMock = { testOk: true, lastBody: null as unknown };
export const mockGateways = () => gateways;

export function makeFinanceHandlers(d: FinanceDeps) {
  const p = (path: string) => `*/v1/admin${path}`;
  const gate = () => {
    const me = d.signedIn();
    return me ? { me } : { res: d.problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.') };
  };
  const find = (me: Me, id: string) => scoped(settlements, me, null).find((r) => r.id === id);
  const superOnly = (me: Me) =>
    me.role === 'super' ? null : d.problem(403, 'FORBIDDEN_ROLE', 'این بخش فقط برای سوپر ادمین است.');
  const gw = (me: Me, id: unknown) => {
    const denied = superOnly(me);
    if (denied) return { res: denied };
    const g = gateways.find((x) => x.id === id);
    return g ? { g } : { res: d.problem(404, 'NOT_FOUND', 'درگاه پیدا نشد.') };
  };
  const command = async (
    request: Request,
    me: Me,
    action: string,
    g: Gateway,
    before: string,
    after: string,
  ) => {
    const b = (await request.json()) as { reason?: string; password?: string };
    const bad = d.checkConfirm(b);
    if (bad) return bad;
    d.logAudit(me, action, { id: g.id, name: g.name }, before, after, b.reason ?? '', 'gateway');
    return null;
  };
  return [
    http.get(p('/gateways'), () => {
      const g = gate();
      if ('res' in g) return g.res;
      return superOnly(g.me) ?? HttpResponse.json({ items: gateways, providers: PROVIDERS });
    }),
    http.post(p('/gateways'), async ({ request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const denied = superOnly(g.me);
      if (denied) return denied;
      const b = (await request.json()) as Record<string, unknown> & {
        name: string;
        provider: string;
        merchantId: string;
        feePercent: number;
      };
      gatewayMock.lastBody = b;
      const bad = d.checkConfirm(b as { reason?: string; password?: string });
      if (bad) return bad;
      const created: Gateway = {
        id: `g${gateways.length + 10}`,
        name: b.name,
        provider: b.provider,
        providerLabel: PROVIDERS.find((x) => x.id === b.provider)?.label ?? b.provider,
        status: 'TEST',
        isDefault: false,
        feePercent: b.feePercent,
        merchantMasked: `••••••${b.merchantId.slice(-4)}`,
        tested: false,
        inFlight: 0,
        successRate24h: null,
        pendingCount: 0,
        lastTxnAt: null,
      };
      gateways = [...gateways, created];
      d.logAudit(
        g.me,
        'GATEWAY_CREATED',
        { id: created.id, name: created.name },
        '—',
        'آزمایشی',
        String(b.reason ?? ''),
        'gateway',
      );
      return HttpResponse.json(created, { status: 201 });
    }),
    http.put(p('/gateways/:id'), async ({ params, request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const r = gw(g.me, params.id);
      if ('res' in r) return r.res;
      const b = (await request.json()) as {
        name: string;
        feePercent: number;
        merchantId?: string;
        secret?: string;
      };
      gatewayMock.lastBody = b;
      const bad = d.checkConfirm(b as { reason?: string; password?: string });
      if (bad) return bad;
      Object.assign(r.g, { name: b.name, feePercent: b.feePercent });
      if (b.merchantId) r.g.merchantMasked = `••••••${b.merchantId.slice(-4)}`;
      if (b.merchantId || b.secret) r.g.tested = false;
      d.logAudit(
        g.me,
        'GATEWAY_EDITED',
        { id: r.g.id, name: r.g.name },
        '—',
        'ویرایش',
        String((b as { reason?: string }).reason ?? ''),
        'gateway',
      );
      return HttpResponse.json(r.g);
    }),
    http.post(p('/gateways/:id/test'), () => {
      const g = gate();
      if ('res' in g) return g.res;
      const ok = gatewayMock.testOk;
      return HttpResponse.json({
        ok,
        latencyMs: 240,
        message: ok ? 'اتصال برقرار است.' : 'درگاه پاسخ نداد.',
      });
    }),
    http.post(p('/gateways/:id/status'), async ({ params, request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const r = gw(g.me, params.id);
      if ('res' in r) return r.res;
      const clone = request.clone();
      const b = (await clone.json()) as { status: 'ACTIVE' | 'OFF'; reason?: string; password?: string };
      if (b.status === 'ACTIVE' && !r.g.tested)
        return d.problem(409, 'NOT_TESTED', 'اول «تست اتصال» باید موفق باشد.');
      if (b.status === 'OFF' && (r.g.isDefault || gateways.filter((x) => x.status === 'ACTIVE').length < 2))
        return d.problem(409, 'LAST_DEFAULT', 'همیشه باید یک درگاه فعال و پیش‌فرض داشته باشیم.');
      const err = await command(request, g.me, 'GATEWAY_STATUS', r.g, r.g.status, b.status);
      if (err) return err;
      r.g.status = b.status;
      return HttpResponse.json(r.g);
    }),
    http.post(p('/gateways/:id/default'), async ({ params, request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const r = gw(g.me, params.id);
      if ('res' in r) return r.res;
      if (r.g.status !== 'ACTIVE') return d.problem(409, 'NOT_ACTIVE', 'فقط درگاه فعال پیش‌فرض می‌شود.');
      const err = await command(request, g.me, 'GATEWAY_DEFAULT', r.g, '—', 'پیش‌فرض');
      if (err) return err;
      gateways.forEach((x) => (x.isDefault = x.id === r.g.id));
      return HttpResponse.json(r.g);
    }),
    http.post(p('/gateways/:id/archive'), async ({ params, request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const r = gw(g.me, params.id);
      if ('res' in r) return r.res;
      if (r.g.isDefault)
        return d.problem(
          409,
          'LAST_DEFAULT',
          'درگاه پیش‌فرض بایگانی نمی‌شود؛ اول درگاه دیگری را پیش‌فرض کنید.',
        );
      if (r.g.inFlight > 0)
        return d.problem(409, 'IN_FLIGHT', `این درگاه ${r.g.inFlight} پرداخت یا بازپرداخت در جریان دارد.`);
      const err = await command(request, g.me, 'GATEWAY_ARCHIVED', r.g, r.g.status, 'بایگانی');
      if (err) return err;
      gateways = gateways.filter((x) => x.id !== r.g.id);
      return new HttpResponse(null, { status: 204 });
    }),
    http.get(p('/settings/finance'), () => {
      const g = gate();
      if ('res' in g) return g.res;
      return superOnly(g.me) ?? HttpResponse.json(financeSettings);
    }),
    http.put(p('/settings/finance'), async ({ request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const denied = superOnly(g.me);
      if (denied) return denied;
      putFinanceHits.count += 1;
      const b = (await request.json()) as FinanceSettings & { reason?: string; password?: string };
      const bad = d.checkConfirm(b);
      if (bad) return bad;
      if (b.defaultCommissionRate < 0 || b.defaultCommissionRate > 100)
        return d.problem(400, 'VALIDATION', 'درصد کمیسیون باید بین ۰ تا ۱۰۰ باشد.');
      const before = financeSettings;
      const { reason: _r, password: _p, ...next } = b;
      void _r;
      void _p;
      d.logAudit(
        g.me,
        'FINANCE_SETTINGS_CHANGED',
        { id: 'finance', name: 'تنظیمات مالی' },
        before,
        next,
        b.reason ?? '',
        'settings',
      );
      financeSettings = next;
      return HttpResponse.json(financeSettings);
    }),
    http.get(p('/finance-overrides'), ({ request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const denied = superOnly(g.me);
      if (denied) return denied;
      const q = new URL(request.url).searchParams;
      const text = (q.get('q') ?? '').trim();
      return HttpResponse.json(
        page(
          overrides.filter((o) => !text || o.name.includes(text)),
          q,
        ),
      );
    }),
    http.get(p('/reports/commission'), ({ request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const q = new URL(request.url).searchParams;
      reportHits.push(q.toString());
      const from = q.get('from');
      const to = q.get('to');
      if (!from || !to || to < from) return d.problem(400, 'VALIDATION', 'بازه‌ی تاریخ نادرست است.');
      const sum = (k: 'orders' | 'grossTotal' | 'commission') => reportRows.reduce((a, r) => a + r[k], 0);
      const body: Report = {
        from,
        to,
        rows: reportRows,
        total: { orders: sum('orders'), grossTotal: sum('grossTotal'), commission: sum('commission') },
      };
      return HttpResponse.json(body);
    }),
    http.get(p('/settlements'), ({ request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const q = new URL(request.url).searchParams;
      return HttpResponse.json(
        page(
          rowsFor(g.me, q, (k) => q.get(k)),
          q,
        ),
      );
    }),
    http.get(p('/restaurant-debts'), ({ request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const q = new URL(request.url).searchParams;
      const level = q.get('level');
      const text = (q.get('q') ?? '').trim();
      const rows = scoped(debts, g.me, q.get('cityId')).filter(
        (r) =>
          (!level || level === 'any' || r.level === level) &&
          r.outstanding > 0 &&
          (!text || r.name.includes(text)),
      );
      return HttpResponse.json(page(rows, q));
    }),
    http.post(p('/settlements/restaurants/:id/finalize'), async ({ params, request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const b = (await request.json()) as { cityId: string; reason?: string; password?: string };
      const bad = d.checkConfirm(b);
      if (bad) return bad;
      const id = `fin-${params.id}`;
      if (settlements.some((x) => x.id === id))
        return d.problem(409, 'NO_ELIGIBLE_ORDERS', 'سفارشی برای تسویه نیست');
      const row = {
        ...settlements.find((x) => x.kind === 'RESTAURANT')!,
        id,
        cityId: b.cityId,
        status: 'PENDING' as const,
      };
      settlements = [row, ...settlements];
      d.logAudit(g.me, 'SETTLEMENT_CLOSED', row, null, row.net, b.reason ?? '', 'settlement');
      return HttpResponse.json(row);
    }),
    http.post(p('/settlements/couriers/:id/finalize'), async ({ params, request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const b = (await request.json()) as {
        cityId: string;
        periodStart: string;
        reason?: string;
        password?: string;
      };
      const bad = d.checkConfirm(b);
      if (bad) return bad;
      if (!closedPeriods(new Date(), 36).some((x) => x.from === b.periodStart))
        return d.problem(400, 'STATEMENT_INVALID', 'این دوره هنوز تمام نشده یا درست نیست');
      const id = `fin-${params.id}`;
      if (settlements.some((x) => x.id === id))
        return d.problem(409, 'STATEMENT_ALREADY_FROZEN', 'سفارشی برای تسویه نیست');
      const row = {
        ...settlements.find((x) => x.kind === 'COURIER')!,
        id,
        cityId: b.cityId,
        status: 'PENDING' as const,
      };
      settlements = [row, ...settlements];
      d.logAudit(g.me, 'SETTLEMENT_CLOSED', row, null, row.net, b.reason ?? '', 'settlement');
      return HttpResponse.json(row);
    }),
    http.post(p('/settlements/:id/copy'), async ({ params, request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const r = find(g.me, String(params.id));
      if (!r) return d.problem(404, 'NOT_FOUND', 'تسویه پیدا نشد.');
      const b = (await request.json()) as { field: 'SHEBA' | 'HOLDER' | 'AMOUNT' };
      copyLog.push({ id: r.id, field: b.field });
      d.logAudit(
        g.me,
        'SETTLEMENT_COPY',
        r,
        '—',
        b.field === 'SHEBA' ? 'شبا' : b.field === 'HOLDER' ? 'نام صاحب حساب' : 'مبلغ',
        '',
        'settlement',
      );
      const value = b.field === 'SHEBA' ? FULL[r.id] : b.field === 'HOLDER' ? r.holderName : String(r.net);
      return HttpResponse.json({ value });
    }),
    http.post(p('/settlements/:id/payout'), async ({ params, request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      payoutHits.count += 1;
      const r = find(g.me, String(params.id));
      if (!r) return d.problem(404, 'NOT_FOUND', 'تسویه پیدا نشد.');
      const b = (await request.json()) as { reason?: string; password?: string };
      const bad = d.checkConfirm(b);
      if (bad) return bad;
      const key = request.headers.get('Idempotency-Key') ?? '';
      if (paidKeys.get(key) === r.id) return HttpResponse.json(r);
      if (r.status === 'DEBTOR')
        return d.problem(409, 'NOT_PAYABLE', 'این رستوران بدهکار است؛ واریزی ثبت نمی‌شود.');
      if (r.status === 'PAID') return d.problem(409, 'ALREADY_RECORDED', 'واریز این تسویه قبلاً ثبت شده است.');
      r.status = 'PAID';
      r.paidAt = new Date().toISOString();
      paidKeys.set(key, r.id);
      d.logAudit(g.me, 'SETTLEMENT_PAID', r, 'PENDING', 'PAID', b.reason ?? '', 'settlement');
      return HttpResponse.json(r);
    }),
  ];
}
