import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';

/** City settings mock (KAN-235, mock builds and tests only). */
type Me = components['schemas']['AdminMe'];
type Config = components['schemas']['AdminCityConfig'];
type Input = components['schemas']['AdminCityInput'];

export interface CityDeps {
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

const week = (from: string, to: string) => [0, 1, 2, 3, 4, 6].map((day) => ({ day, ranges: [{ from, to }] }));
const seed = (): Config[] => [
  {
    id: 'shahreza',
    name: 'شهرضا',
    active: true,
    center: { lat: 32.0, lng: 51.87 },
    radiusKm: 12,
    hours: { days: week('10:00', '23:00') },
    supportPhone: '03199998888',
    restaurantCount: 24,
    courierCount: 31,
  },
  {
    id: 'nain',
    name: 'نائین',
    active: false,
    center: { lat: 32.86, lng: 53.09 },
    radiusKm: 8,
    hours: { days: [] },
    supportPhone: null,
    restaurantCount: 0,
    courierCount: 0,
  },
  {
    id: 'jam',
    name: 'جم',
    active: false,
    center: { lat: 27.83, lng: 52.32 },
    radiusKm: 6,
    hours: { days: [] },
    supportPhone: null,
    restaurantCount: 0,
    courierCount: 0,
  },
];
let cities = seed();
export const cityMock = { lastBody: null as unknown };
export const resetCityMock = () => {
  cities = seed();
  cityMock.lastBody = null;
};
export const mockCities = () => cities;

const text = (c: Pick<Config, 'active' | 'radiusKm'>) =>
  `${c.active ? 'فعال' : 'غیرفعال'}، ${c.radiusKm} کیلومتر`;

export function makeCityHandlers(d: CityDeps) {
  const p = (path: string) => `*/v1/admin${path}`;
  const guard = (): { me: Me } | { res: Response } => {
    const me = d.signedIn();
    if (!me) return { res: d.problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.') };
    if (me.role !== 'super')
      return { res: d.problem(403, 'FORBIDDEN_ROLE', 'فقط سوپر ادمین به این بخش دسترسی دارد.') };
    return { me };
  };
  return [
    http.get(p('/city-settings'), () => {
      const g = guard();
      if ('res' in g) return g.res;
      return HttpResponse.json({ items: cities });
    }),
    http.post(p('/city-settings'), async ({ request }) => {
      const g = guard();
      if ('res' in g) return g.res;
      const { reason, password, ...body } = (await request.json()) as Input & {
        reason?: string;
        password?: string;
      };
      const bad = d.checkConfirm({ reason, password });
      if (bad) return bad;
      if (cities.some((c) => c.name === body.name))
        return d.problem(409, 'CITY_EXISTS', 'شهری با این نام قبلاً ساخته شده است.');
      cityMock.lastBody = body;
      const created: Config = {
        ...body,
        id: `c${cities.length + 1}`,
        active: false,
        restaurantCount: 0,
        courierCount: 0,
      };
      cities = [...cities, created];
      d.logAudit(
        g.me,
        'CITY_CREATED',
        { id: created.id, name: created.name },
        '—',
        'غیرفعال',
        reason ?? '',
        'city',
      );
      return HttpResponse.json(created, { status: 201 });
    }),
    http.put(p('/city-settings/:id'), async ({ request, params }) => {
      const g = guard();
      if ('res' in g) return g.res;
      const { reason, password, ...body } = (await request.json()) as Input & {
        active: boolean;
        reason?: string;
        password?: string;
      };
      const bad = d.checkConfirm({ reason, password });
      if (bad) return bad;
      const old = cities.find((c) => c.id === params.id);
      if (!old) return d.problem(404, 'NOT_FOUND', 'این شهر پیدا نشد.');
      if (body.active && (body.hours.days.length === 0 || !body.radiusKm))
        return d.problem(400, 'VALIDATION', 'برای فعال‌سازی محدوده و ساعت کاری لازم است.');
      cityMock.lastBody = body;
      const next: Config = { ...old, ...body };
      cities = cities.map((c) => (c.id === old.id ? next : c));
      d.logAudit(
        g.me,
        old.active === next.active ? 'CITY_UPDATED' : 'CITY_STATUS_CHANGED',
        { id: old.id, name: old.name },
        text(old),
        text(next),
        reason ?? '',
        'city',
      );
      return HttpResponse.json(next);
    }),
  ];
}
