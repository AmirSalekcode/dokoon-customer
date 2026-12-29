import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';
import type { AdminsDeps } from './admins';

/** Fleets mock (D-257, mock builds and tests only). */
type Fleet = components['schemas']['AdminFleet'];
const seed = (): Fleet[] => [
  { id: 'fl1', name: 'ناوگان مرکز', type: 'motor_team', cityId: 'shahreza', managerId: 'fm1', active: true },
];
let fleets = seed();
export const resetFleetsMock = () => void (fleets = seed());

export function makeFleetHandlers({ signedIn, problem, checkConfirm, logAudit }: Omit<AdminsDeps, 'cities'>) {
  const scoped = () => {
    const me = signedIn();
    return { me, rows: fleets.filter((f) => !me?.city || f.cityId === me.city.id) };
  };
  return [
    http.get('*/v1/admin/fleets', () => {
      const { me, rows } = scoped();
      return me
        ? HttpResponse.json({ items: rows, nextCursor: null })
        : problem(401, 'UNAUTHORIZED', 'وارد شوید.');
    }),
    http.post('*/v1/admin/fleets', async ({ request }) => {
      const { me } = scoped();
      if (!me) return problem(401, 'UNAUTHORIZED', 'وارد شوید.');
      const b = (await request.json()) as components['schemas']['AdminFleetInput'] & {
        reason: string;
        password: string;
      };
      const bad = checkConfirm(b);
      if (bad) return bad;
      const f: Fleet = {
        id: `fl${fleets.length + 1}`,
        name: b.name,
        type: b.type,
        cityId: b.cityId,
        managerId: `fm${fleets.length + 1}`,
        active: true,
      };
      fleets = [f, ...fleets];
      logAudit(me, 'fleet.create', { id: f.id, name: f.name }, null, { name: f.name }, b.reason);
      return HttpResponse.json(f, { status: 201 });
    }),
    http.put('*/v1/admin/fleets/:id/commission', async ({ params, request }) => {
      const { me, rows } = scoped();
      if (!me) return problem(401, 'UNAUTHORIZED', 'وارد شوید.');
      if (me.role !== 'super') return problem(403, 'FORBIDDEN_ROLE', 'این کار فقط با سوپر ادمین است.');
      const f = rows.find((x) => x.id === params.id);
      if (!f) return problem(404, 'NOT_FOUND', 'ناوگان پیدا نشد.');
      const b = (await request.json()) as { commissionRate: number | null; reason: string; password: string };
      const bad = checkConfirm(b);
      if (bad) return bad;
      logAudit(
        me,
        'fleet.commission',
        { id: f.id, name: f.name },
        f.commissionRate ?? null,
        b.commissionRate,
        b.reason,
      );
      f.commissionRate = b.commissionRate;
      return HttpResponse.json(f);
    }),
    http.put('*/v1/admin/fleets/:id/suspension', async ({ params, request }) => {
      const { me, rows } = scoped();
      if (!me) return problem(401, 'UNAUTHORIZED', 'وارد شوید.');
      const f = rows.find((x) => x.id === params.id);
      if (!f) return problem(404, 'NOT_FOUND', 'ناوگان پیدا نشد.');
      const b = (await request.json()) as { suspended: boolean; reason: string; password: string };
      const bad = checkConfirm(b);
      if (bad) return bad;
      logAudit(
        me,
        'fleet.suspension',
        { id: f.id, name: f.name },
        { active: f.active },
        { active: !b.suspended },
        b.reason,
      );
      f.active = !b.suspended;
      return new HttpResponse(null, { status: 204 });
    }),
  ];
}
