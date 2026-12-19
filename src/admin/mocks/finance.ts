import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';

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
      dokoonCourierFee: 0,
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
      commission: 684_000,
      dokoonCourierFee: 150_000,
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
    cour({ id: 'c3', name: 'امیر نوری', cityId: 'nain', status: 'PENDING', earned: 300_000, net: 300_000 }),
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
};
export const mockSettlements = () => settlements;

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

export function makeFinanceHandlers(d: FinanceDeps) {
  const p = (path: string) => `*/v1/admin${path}`;
  const gate = () => {
    const me = d.signedIn();
    return me ? { me } : { res: d.problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.') };
  };
  const find = (me: Me, id: string) => scoped(settlements, me, null).find((r) => r.id === id);
  return [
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
