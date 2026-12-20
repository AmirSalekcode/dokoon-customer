import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';

/** Admin accounts mock (KAN-236, mock builds and tests only). No password is ever stored or returned. */
type Me = components['schemas']['AdminMe'];
type Account = components['schemas']['AdminAccount'];
type Create = components['schemas']['AdminAccountInput'];

export interface AdminsDeps {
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
  cities: () => { id: string; name: string; active: boolean }[];
}

const seed = (): Account[] => [
  {
    id: 'a1',
    name: 'امیر (مؤسس)',
    mobileMasked: '0913***0001',
    email: 'founder@dokoon.app',
    role: 'super',
    city: null,
    active: true,
    lastLoginAt: '2026-12-20T09:00:00.000Z',
  },
  {
    id: 'a2',
    name: 'نماینده‌ی شهرضا',
    mobileMasked: '0913***0002',
    email: 'shahreza@dokoon.app',
    role: 'city',
    city: { id: 'shahreza', name: 'شهرضا', active: true },
    active: true,
    lastLoginAt: null,
  },
];
let accounts = seed();
export const adminsMock = { lastBody: null as unknown };
export const resetAdminsMock = () => {
  accounts = seed();
  adminsMock.lastBody = null;
};
export const mockAccounts = () => accounts;

export function makeAdminsHandlers(d: AdminsDeps) {
  const p = (path: string) => `*/v1/admin${path}`;
  const guard = (): { me: Me } | { res: Response } => {
    const me = d.signedIn();
    if (!me) return { res: d.problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.') };
    if (me.role !== 'super')
      return { res: d.problem(403, 'FORBIDDEN_ROLE', 'فقط سوپر ادمین به این بخش دسترسی دارد.') };
    return { me };
  };
  return [
    http.get(p('/admins'), () => {
      const g = guard();
      if ('res' in g) return g.res;
      return HttpResponse.json({ items: accounts });
    }),
    http.post(p('/admins'), async ({ request }) => {
      const g = guard();
      if ('res' in g) return g.res;
      const { reason, password, ...body } = (await request.json()) as Create & {
        reason?: string;
        password?: string;
      };
      const bad = d.checkConfirm({ reason, password });
      if (bad) return bad;
      const city = d.cities().find((c) => c.id === body.cityId) ?? null;
      if (body.role === 'city' && !city) return d.problem(400, 'VALIDATION', 'شهر را انتخاب کنید.');
      if (accounts.some((a) => a.email === body.email))
        return d.problem(409, 'ADMIN_EXISTS', 'ادمینی با این ایمیل وجود دارد.');
      adminsMock.lastBody = body;
      const made: Account = {
        id: `a${accounts.length + 1}`,
        name: body.name,
        mobileMasked: `${body.mobile.slice(0, 4)}***${body.mobile.slice(-4)}`,
        email: body.email,
        role: body.role,
        city: body.role === 'city' ? city : null,
        active: true,
        lastLoginAt: null,
      };
      accounts = [...accounts, made];
      d.logAudit(
        g.me,
        'ADMIN_CREATED',
        { id: made.id, name: made.name },
        '—',
        made.role === 'super' ? 'سوپر ادمین' : `ادمین شهر · ${made.city?.name}`,
        reason ?? '',
        'admin',
      );
      return HttpResponse.json(made, { status: 201 });
    }),
    http.post(p('/admins/:id/status'), async ({ request, params }) => {
      const g = guard();
      if ('res' in g) return g.res;
      const { reason, password, active } = (await request.json()) as {
        active: boolean;
        reason?: string;
        password?: string;
      };
      const bad = d.checkConfirm({ reason, password });
      if (bad) return bad;
      const old = accounts.find((a) => a.id === params.id);
      if (!old) return d.problem(404, 'NOT_FOUND', 'این ادمین پیدا نشد.');
      if (!active && old.id === g.me.id)
        return d.problem(409, 'CANNOT_DISABLE_SELF', 'نمی‌توانید دسترسی خودتان را ببندید.');
      const next = { ...old, active };
      accounts = accounts.map((a) => (a.id === old.id ? next : a));
      d.logAudit(
        g.me,
        'ADMIN_STATUS_CHANGED',
        { id: old.id, name: old.name },
        old.active ? 'فعال' : 'غیرفعال',
        active ? 'فعال' : 'غیرفعال',
        reason ?? '',
        'admin',
      );
      return HttpResponse.json(next);
    }),
  ];
}
