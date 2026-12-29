import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';

/** Marketing mock (KAN-232+, mock builds and tests only): banners. The server derives nothing else the panel shows. */
type Banner = components['schemas']['Banner'];
type Code = components['schemas']['DiscountCode'];
type CodeInput = components['schemas']['DiscountCodeInput'];
type Preview = components['schemas']['DiscountPreview'];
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

function seedCodes(): Code[] {
  const base = { cap: null, minOrder: null, restaurant: null, personal: null, perUserLimit: 1 };
  return [
    {
      ...base,
      id: 'c1',
      code: 'YALDA20',
      kind: 'CAMPAIGN',
      payer: 'LOGHMECHI',
      type: 'PERCENT',
      value: 20,
      cap: 60_000,
      minOrder: 150_000,
      usageLimit: 500,
      used: 120,
      expiresDay: dayFrom(10),
      enabled: true,
    },
    {
      ...base,
      id: 'c2',
      code: 'NAPEL15',
      kind: 'CAMPAIGN',
      payer: 'RESTAURANT',
      restaurant: { id: 'r2', name: DEST_NAMES.r2 },
      type: 'AMOUNT',
      value: 15_000,
      usageLimit: 50,
      used: 50,
      expiresDay: dayFrom(30),
      enabled: true,
    },
    {
      ...base,
      id: 'c3',
      code: 'AZAR10',
      kind: 'CAMPAIGN',
      payer: 'LOGHMECHI',
      type: 'PERCENT',
      value: 10,
      usageLimit: 100,
      used: 7,
      expiresDay: dayFrom(-4),
      enabled: true,
    },
    {
      ...base,
      id: 'c4',
      code: 'REF8K2QX',
      kind: 'PERSONAL_REFUND',
      payer: 'LOGHMECHI',
      type: 'AMOUNT',
      value: 185_000,
      usageLimit: 1,
      used: 0,
      expiresDay: dayFrom(80),
      enabled: true,
      personal: {
        customerName: 'مریم احمدی',
        orderId: 'o1042',
        orderNumber: '۱۰۴۲',
        createdBy: 'نماینده‌ی شهرضا',
        createdAt: '2026-12-18T10:00:00Z',
      },
    },
  ];
}
let codes = seedCodes();
export const mockCodes = () => codes;
export const COMMISSION_RATE = 12;

export function resetMarketingMock() {
  banners = seedBanners();
  codes = seedCodes();
  marketingMock.uploads = 0;
}

/** The server's split of a sample order (food 500 000 + delivery 50 000). The rate is floored (D-209). */
export function previewFor(b: {
  payer: 'LOGHMECHI' | 'RESTAURANT';
  type: 'PERCENT' | 'AMOUNT';
  value: number;
  cap?: number | null;
}): Preview {
  const itemsTotal = 500_000;
  const deliveryFee = 50_000;
  let discount = b.type === 'PERCENT' ? Math.floor((itemsTotal * b.value) / 100) : b.value;
  if (b.cap) discount = Math.min(discount, b.cap);
  discount = Math.min(discount, itemsTotal);
  const dokoon = b.payer === 'LOGHMECHI';
  const gross = itemsTotal + deliveryFee - (dokoon ? 0 : discount);
  const commission = Math.floor((gross * COMMISSION_RATE) / 100);
  return {
    itemsTotal,
    deliveryFee,
    discount,
    customerPays: dokoon ? gross - discount : gross,
    commissionRate: COMMISSION_RATE,
    commission,
    restaurantShare: gross - commission,
    loghmechiCost: dokoon ? discount : 0,
  };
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
    http.get(p('/discount-codes'), ({ request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const u = new URL(request.url).searchParams;
      const kind = u.get('kind');
      const q = (u.get('q') ?? '').toUpperCase();
      const page = Math.max(1, Number(u.get('page')) || 1);
      const pageSize = Math.min(100, Math.max(1, Number(u.get('pageSize')) || 20));
      const rows = codes.filter((c) => (!kind || c.kind === kind) && (!q || c.code.includes(q)));
      return HttpResponse.json({
        items: rows.slice((page - 1) * pageSize, page * pageSize),
        total: rows.length,
      });
    }),
    http.post(p('/discount-codes/preview'), async ({ request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const b = (await request.json()) as Parameters<typeof previewFor>[0];
      if (!b.value || b.value < 1) return d.problem(400, 'VALIDATION', 'مقدار تخفیف معتبر نیست.');
      return HttpResponse.json(previewFor(b));
    }),
    http.post(p('/discount-codes'), async ({ request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const b = (await request.json()) as CodeInput;
      if (
        !/^[A-Z0-9]{4,20}$/.test(b.code) ||
        b.expiresDay < dayFrom(0) ||
        (b.payer === 'RESTAURANT' && !b.restaurantId)
      )
        return d.problem(400, 'VALIDATION', 'اطلاعات کد کامل نیست.');
      if (codes.some((c) => c.code === b.code))
        return d.problem(409, 'CODE_TAKEN', 'این کد قبلاً ساخته شده است.');
      const created: Code = {
        id: `c${codes.length + 10}`,
        code: b.code,
        kind: 'CAMPAIGN',
        payer: b.payer,
        restaurant: b.restaurantId
          ? { id: b.restaurantId, name: DEST_NAMES[b.restaurantId] ?? b.restaurantId }
          : null,
        type: b.type,
        value: b.value,
        cap: b.cap ?? null,
        minOrder: b.minOrder ?? null,
        usageLimit: b.usageLimit,
        perUserLimit: b.perUserLimit,
        used: 0,
        expiresDay: b.expiresDay,
        enabled: true,
        personal: null,
      };
      codes = [created, ...codes];
      d.logAudit(g.me, 'CODE_CREATED', { id: created.id, name: created.code }, '—', 'ساخته شد', '', 'code');
      return HttpResponse.json(created, { status: 201 });
    }),
    http.post(p('/discount-codes/:id/status'), async ({ params, request }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const old = codes.find((x) => x.id === params.id);
      if (!old) return d.problem(404, 'NOT_FOUND', 'کد پیدا نشد.');
      if (old.kind === 'PERSONAL_REFUND')
        return d.problem(409, 'CONFLICT', 'کد شخصی بازپرداخت از اینجا تغییر نمی‌کند.');
      const b = (await request.json()) as { enabled: boolean };
      const next = { ...old, enabled: b.enabled };
      codes = codes.map((x) => (x.id === old.id ? next : x));
      d.logAudit(
        g.me,
        'CODE_STATUS',
        { id: old.id, name: old.code },
        old.enabled ? 'فعال' : 'غیرفعال',
        b.enabled ? 'فعال' : 'غیرفعال',
        '',
        'code',
      );
      return HttpResponse.json(next);
    }),
    http.get(p('/discount-codes/:id/usage'), ({ params }) => {
      const g = gate();
      if ('res' in g) return g.res;
      const c = codes.find((x) => x.id === params.id);
      if (!c) return d.problem(404, 'NOT_FOUND', 'کد پیدا نشد.');
      const items = Array.from({ length: Math.min(c.used, 3) }, (_, i) => ({
        orderId: `o${2000 + i}`,
        orderNumber: String(2000 + i),
        customerMasked: `0912•••${1000 + i}`,
        amount: 40_000 + i * 1000,
        at: `2026-12-1${i + 5}T12:00:00Z`,
      }));
      return HttpResponse.json({ items, total: c.used });
    }),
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
