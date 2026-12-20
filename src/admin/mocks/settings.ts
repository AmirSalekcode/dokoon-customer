import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';
import { MOCK_LIMITS } from './orders';

/** Platform settings mock (KAN-237, mock builds and tests only). */
type Me = components['schemas']['AdminMe'];
type General = components['schemas']['GeneralSettings'];
type Pause = components['schemas']['CityPause'];

export interface SettingsDeps {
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
  cities: () => { id: string; name: string }[];
}

const INITIAL_LIMITS = { ...MOCK_LIMITS };
const seedGeneral = (): General => ({
  brand: 'دکون',
  minVersion: '1.0.0',
  terms: 'قوانین و مقررات استفاده از دکون…',
  privacy: 'سیاست حفظ حریم خصوصی دکون…',
  settlementHolder: 'شرکت دکون',
  settlementShebaMasked: 'IR76**********9887766',
});
let general = seedGeneral();
let pauses: Record<string, Pause> = {};
export const settingsMock = { lastBody: null as unknown };
export const resetSettingsMock = () => {
  general = seedGeneral();
  pauses = {};
  Object.assign(MOCK_LIMITS, INITIAL_LIMITS);
  settingsMock.lastBody = null;
};
export const mockGeneral = () => general;
export const mockPauses = () => pauses;

const strip = <T extends { reason?: string; password?: string }>({ reason, password, ...rest }: T) => ({
  reason,
  password,
  rest,
});

export function makeSettingsHandlers(d: SettingsDeps) {
  const p = (path: string) => `*/v1/admin${path}`;
  const gate = (superOnly: boolean): { me: Me } | { res: Response } => {
    const me = d.signedIn();
    if (!me) return { res: d.problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.') };
    if (superOnly && me.role !== 'super')
      return { res: d.problem(403, 'FORBIDDEN_ROLE', 'فقط سوپر ادمین به این بخش دسترسی دارد.') };
    return { me };
  };
  const pauseOf = (c: { id: string; name: string }): Pause =>
    pauses[c.id] ?? { cityId: c.id, cityName: c.name, paused: false, message: '', since: null };
  return [
    http.put(p('/settings/order-limits'), async ({ request }) => {
      const g = gate(true);
      if ('res' in g) return g.res;
      const { reason, password, rest } = strip(
        (await request.json()) as components['schemas']['OrderLimits'] & {
          reason?: string;
          password?: string;
        },
      );
      const bad = d.checkConfirm({ reason, password });
      if (bad) return bad;
      settingsMock.lastBody = rest;
      const before = { ...MOCK_LIMITS };
      Object.assign(MOCK_LIMITS, rest);
      d.logAudit(
        g.me,
        'ORDER_LIMITS_CHANGED',
        { id: 'order-limits', name: 'سقف گیرکردن سفارش' },
        before,
        rest,
        reason ?? '',
        'settings',
      );
      return HttpResponse.json(MOCK_LIMITS);
    }),
    http.get(p('/settings/general'), () => {
      const g = gate(true);
      return 'res' in g ? g.res : HttpResponse.json(general);
    }),
    http.put(p('/settings/general'), async ({ request }) => {
      const g = gate(true);
      if ('res' in g) return g.res;
      const { reason, password, rest } = strip(
        (await request.json()) as components['schemas']['GeneralSettingsUpdate'],
      );
      const bad = d.checkConfirm({ reason, password });
      if (bad) return bad;
      settingsMock.lastBody = rest;
      const { settlementSheba, ...fields } = rest as typeof rest & { settlementSheba?: string };
      const shebaChanged = !!settlementSheba;
      general = {
        ...general,
        ...fields,
        ...(settlementSheba
          ? { settlementShebaMasked: `${settlementSheba.slice(0, 4)}**********${settlementSheba.slice(-7)}` }
          : {}),
      };
      d.logAudit(
        g.me,
        shebaChanged ? 'SETTLEMENT_SHEBA_CHANGED' : 'GENERAL_SETTINGS_CHANGED',
        { id: 'general', name: 'تنظیمات عمومی' },
        '—',
        shebaChanged ? 'شبای جدید' : 'ذخیره شد',
        reason ?? '',
        'settings',
      );
      return HttpResponse.json(general);
    }),
    http.get(p('/settings/order-pauses'), () => {
      const g = gate(false);
      if ('res' in g) return g.res;
      const list = d.cities().filter((c) => g.me.role === 'super' || c.id === g.me.city?.id);
      return HttpResponse.json({ items: list.map(pauseOf) });
    }),
    http.put(p('/settings/order-pauses/:cityId'), async ({ request, params }) => {
      const g = gate(true);
      if ('res' in g) return g.res;
      const { reason, password, rest } = strip(
        (await request.json()) as components['schemas']['CityPauseUpdate'],
      );
      const bad = d.checkConfirm({ reason, password });
      if (bad) return bad;
      const city = d.cities().find((c) => c.id === params.cityId);
      if (!city) return d.problem(404, 'NOT_FOUND', 'این شهر پیدا نشد.');
      if (rest.paused && rest.message.trim().length < 5)
        return d.problem(400, 'VALIDATION', 'پیام به مشتری را کامل‌تر بنویسید.');
      settingsMock.lastBody = rest;
      const before = pauseOf(city);
      pauses[city.id] = { ...before, ...rest, since: rest.paused ? new Date().toISOString() : null };
      d.logAudit(
        g.me,
        'ORDER_PAUSE_CHANGED',
        { id: city.id, name: city.name },
        before.paused ? 'متوقف' : 'فعال',
        rest.paused ? 'متوقف' : 'فعال',
        reason ?? '',
        'city',
      );
      return HttpResponse.json(pauses[city.id]);
    }),
  ];
}
