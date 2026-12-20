import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';

/** Marketing mock (KAN-232+, mock builds and tests only): banners. The server derives nothing else the panel shows. */
type Banner = components['schemas']['Banner'];
type BannerInput = components['schemas']['BannerInput'];
type Me = components['schemas']['AdminMe'];
type Problem = (status: number, code: string, message: string) => Response;

export interface MarketingDeps {
  signedIn: () => Me | null;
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

const CITY_NAMES: Record<string, string> = { shahreza: 'شهرضا', nain: 'نائین', jam: 'جم' };
const IMG = 'https://cdn.dokoon.example/banners';
const DEST_NAMES: Record<string, string> = {
  r1: 'رستوران سنتی شهرضا',
  r2: 'پیتزا ناپل',
  kebab: 'کباب',
  pizza: 'پیتزا',
};

/** Seed days are relative to the real clock so «active / scheduled / ended» stay true whenever tests run. */
const dayFrom = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

function seedBanners(): Banner[] {
  const mk = (
    id: string,
    title: string,
    kind: Banner['kind'],
    startOffset: number,
    endOffset: number,
    destination: Banner['destination'],
    enabled = true,
    cityId = 'shahreza',
  ): Banner => ({
    id,
    title,
    kind,
    cityId,
    cityName: CITY_NAMES[cityId],
    imageUrl: `${IMG}/${id}.jpg`,
    startDay: dayFrom(startOffset),
    endDay: dayFrom(endOffset),
    destination,
    enabled,
  });
  return [
    mk('b1', 'تخفیف شب یلدا', 'MAIN', -3, 5, { kind: 'offers' }),
    mk('b2', 'ارسال رایگان اولین سفارش', 'PROMO', -10, 20, { kind: 'none' }, false),
    mk('b3', 'منوی پاییزی', 'PROMO', -40, -5, { kind: 'rest', id: 'r1', name: DEST_NAMES.r1 }),
    mk('b4', 'جشنواره‌ی پیتزا', 'MAIN', 4, 14, { kind: 'cat', id: 'pizza', name: DEST_NAMES.pizza }),
    mk('b5', 'بنر نائین', 'MAIN', -1, 9, { kind: 'offers' }, true, 'nain'),
  ];
}
let banners = seedBanners();
export const mockBanners = () => banners;
export const marketingMock = { uploads: 0 };

export function resetMarketingMock() {
  banners = seedBanners();
  marketingMock.uploads = 0;
}

export function makeMarketingHandlers(d: MarketingDeps) {
  const p = (path: string) => `*/v1/admin${path}`;
  const gate = (): { me: Me } | { res: Response } => {
    const me = d.signedIn();
    return me ? { me } : { res: d.problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.') };
  };
  /** The server's city rule: a city admin only reaches its own city (403), a super admin all. */
  const cityOk = (me: Me, cityId: string) => me.role === 'super' || me.city?.id === cityId;
  const fromInput = (b: BannerInput, imageUrl: string, id: string, enabled: boolean): Banner => ({
    id,
    title: b.title.trim(),
    kind: b.kind,
    cityId: b.cityId,
    cityName: CITY_NAMES[b.cityId] ?? b.cityId,
    imageUrl,
    startDay: b.startDay,
    endDay: b.endDay,
    destination: {
      kind: b.destination.kind,
      ...(b.destination.id
        ? { id: b.destination.id, name: DEST_NAMES[b.destination.id] ?? b.destination.id }
        : {}),
    },
    enabled,
  });
  const invalid = (b: BannerInput) =>
    b.title.trim().length < 2 ||
    b.title.trim().length > 60 ||
    b.endDay < b.startDay ||
    ((b.destination.kind === 'rest' || b.destination.kind === 'cat') && !b.destination.id);
  return [
    http.get(p('/banners'), ({ request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const q = new URL(request.url).searchParams.get('cityId');
      const items = banners.filter((x) =>
        g.me.role === 'super' ? !q || x.cityId === q : x.cityId === g.me.city?.id,
      );
      return HttpResponse.json({ items });
    }),
    http.post(p('/uploads/banner-image'), () => {
      const g = gate();
      if ('res' in g) return g.res;
      marketingMock.uploads += 1;
      return HttpResponse.json(
        { imageId: `img${marketingMock.uploads}`, url: `${IMG}/upload${marketingMock.uploads}.jpg` },
        { status: 201 },
      );
    }),
    http.post(p('/banners'), async ({ request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const b = (await request.json()) as BannerInput;
      if (!cityOk(g.me, b.cityId)) return d.problem(403, 'FORBIDDEN_CITY', 'این شهر در دسترس شما نیست.');
      if (invalid(b) || !b.imageId) return d.problem(400, 'VALIDATION', 'اطلاعات بنر کامل نیست.');
      const created = fromInput(b, `${IMG}/${b.imageId}.jpg`, `b${banners.length + 10}`, true);
      banners = [created, ...banners];
      d.logAudit(
        g.me,
        'BANNER_CREATED',
        { id: created.id, name: created.title },
        '—',
        'ساخته شد',
        '',
        'banner',
      );
      return HttpResponse.json(created, { status: 201 });
    }),
    http.put(p('/banners/:id'), async ({ params, request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const old = banners.find((x) => x.id === params.id);
      if (!old) return d.problem(404, 'NOT_FOUND', 'بنر پیدا نشد.');
      const b = (await request.json()) as BannerInput;
      if (!cityOk(g.me, old.cityId) || !cityOk(g.me, b.cityId))
        return d.problem(403, 'FORBIDDEN_CITY', 'این شهر در دسترس شما نیست.');
      if (invalid(b)) return d.problem(400, 'VALIDATION', 'اطلاعات بنر کامل نیست.');
      const next = fromInput(b, b.imageId ? `${IMG}/${b.imageId}.jpg` : old.imageUrl, old.id, old.enabled);
      banners = banners.map((x) => (x.id === old.id ? next : x));
      d.logAudit(g.me, 'BANNER_EDITED', { id: old.id, name: old.title }, old.title, next.title, '', 'banner');
      return HttpResponse.json(next);
    }),
    http.post(p('/banners/:id/status'), async ({ params, request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const old = banners.find((x) => x.id === params.id);
      if (!old) return d.problem(404, 'NOT_FOUND', 'بنر پیدا نشد.');
      if (!cityOk(g.me, old.cityId)) return d.problem(403, 'FORBIDDEN_CITY', 'این شهر در دسترس شما نیست.');
      const b = (await request.json()) as { enabled: boolean };
      if (old.endDay < dayFrom(0)) return d.problem(409, 'CONFLICT', 'بنر پایان‌یافته دوباره فعال نمی‌شود.');
      const next = { ...old, enabled: b.enabled };
      banners = banners.map((x) => (x.id === old.id ? next : x));
      d.logAudit(
        g.me,
        'BANNER_STATUS',
        { id: old.id, name: old.title },
        old.enabled ? 'فعال' : 'غیرفعال',
        b.enabled ? 'فعال' : 'غیرفعال',
        '',
        'banner',
      );
      return HttpResponse.json(next);
    }),
  ];
}
