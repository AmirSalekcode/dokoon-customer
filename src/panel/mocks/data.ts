import type {
  DayHours,
  DocType,
  Food,
  FoodDiscount,
  MenuCategory,
  DebtBalance,
  Notification,
  OptionGroup,
  Order,
  OrderAction,
  RejectReason,
  Report,
  RestaurantProfile,
  RestaurantSettings,
  Settlement,
} from '../api/types';
import { FINANCE_EXAMPLES, financeExample, orderFinance } from '@/sharedMocks/finance';
import {
  OTHER_OWNER,
  SAMPLE_ATTACHMENTS,
  SAMPLE_HOURS,
  seedTicket,
  type StoredTicket,
  type TicketReasonData,
} from '@/sharedMocks/support';
import { BRAND } from '@/brand';

/**
 * Sample data for the restaurant mock API, taken from the restaurant prototype
 * (prototype-restaurant/App.dc.html). Wire format = contract: ASCII digits, integer toman, ISO times;
 * the app formats Persian digits. Times are relative to `now` so the demo always looks fresh.
 */
const MIN = 60_000;
const iso = (ms: number) => new Date(ms).toISOString();

export const OTP_CODE = '1234';
/**
 * Demo phones for every registration status (any other valid phone = active restaurant).
 * `new` = no restaurant for this phone yet → registration wizard (proposed status, contract-notes 26).
 */
export type DemoStatus = 'new' | 'pending' | 'needs_docs' | 'rejected';
export const DEMO_STATUS_PHONES: Record<string, DemoStatus> = {
  '09130000000': 'new',
  '09130000001': 'pending',
  '09130000002': 'needs_docs',
  '09130000003': 'rejected',
};
export const DEMO_REJECT_REASON = 'تصویر مجوز کسب خوانا نبود؛ لطفاً دوباره ثبت‌نام کنید.';
export const DEMO_MISSING_DOCS = ['lic'];
export const ACCEPT_TIMEOUT_SEC = 180;

export const appConfig = { minVersion: '0.0.0', maintenance: false };

export const profile: RestaurantProfile = {
  id: 'rest-zagros',
  name: 'کبابی سنتی زاگرس',
  ownerName: 'مهدی رضایی',
  phoneMasked: '0913•••4567',
  address: 'شهرضا، خیابان امام، نبش کوچه‌ی 12',
  lat: 32.0086,
  lng: 51.8668,
  shebaMasked: 'IR62 **** **** **** **** 4567',
  rating: 4.7,
  reviewCount: 1240,
  open: true,
  commissionPercent: 12,
  // Admin debt cap (D-219; [پیش‌فرض] 3,000,000 as server data, never a client default).
  debtLimit: 3_000_000,
  pendingShebaChange: false,
  // Partner terms (D-250): accepted by default; `dk-mock-terms=v2` in localStorage raises the version (see db).
  termsAccepted: true,
  termsVersion: 'v1',
};

/** Partner terms text served by the mock (the real text is written in the admin general settings, D-250). */
export const partnerTerms = (version: string) => ({
  title: 'قوانین همکاری رستوران‌ها',
  version,
  body: [
    `انتخاب و به‌روز نگه‌داشتن روش ارسال (پیک رستوران یا پیک ${BRAND.name}) مسئولیت رستوران است.`,
    `اگر پیک رستوران در دسترس نباشد و سفارش ثبت شده باشد، مابه‌التفاوت هزینه‌ی پیک ${BRAND.name} از تسویه‌ی بعدی رستوران کم می‌شود.`,
    'هزینه‌های لغو یا ردِ سفارش به تقصیر رستوران (کارمزد درگاه و هزینه‌ی لغو) از تسویه‌ی بعدی کم می‌شود.',
  ].join('\n'),
});

/** Sample numbers only (the server prices the rescue, D-249): what a Dokoon courier costs for a mock order. */
export const SAMPLE_LOGHMECHI_FEE = 45_000;

export const docTypes: DocType[] = [
  {
    id: 'lic',
    label: 'مجوز کسب',
    hint: 'عکس یا PDF',
    required: true,
    accept: ['image/jpeg', 'image/png', 'application/pdf'],
    maxMb: 10,
    stage: 'registration',
    uploaded: false,
  },
  {
    id: 'nid',
    label: 'کارت ملی مدیر',
    hint: 'عکس واضح',
    required: true,
    accept: ['image/jpeg', 'image/png'],
    maxMb: 5,
    stage: 'registration',
    uploaded: false,
  },
  {
    id: 'logo',
    label: 'لوگو و عکس رستوران',
    hint: 'اختیاری',
    required: false,
    accept: ['image/jpeg', 'image/png', 'image/webp'],
    maxMb: 5,
    stage: 'registration',
    uploaded: false,
  },
];

/** `appliesTo` hides a reason by data (D-208): «آدرس خارج از محدوده است» never shows for PICKUP. */
export const rejectReasons: Required<RejectReason>[] = [
  { id: 'r1', label: 'مواد اولیه تمام شده', fault: 'RESTAURANT', appliesTo: ['DELIVERY', 'PICKUP'] },
  { id: 'r2', label: 'رستوران شلوغ است', fault: 'RESTAURANT', appliesTo: ['DELIVERY', 'PICKUP'] },
  { id: 'r3', label: 'نزدیک ساعت بسته شدن', fault: 'RESTAURANT', appliesTo: ['DELIVERY', 'PICKUP'] },
  { id: 'r4', label: 'آدرس خارج از محدوده است', fault: 'NONE', appliesTo: ['DELIVERY'] },
];

export const hours: DayHours[] = [
  { day: 0, on: true, from: '11:00', to: '23:00' },
  { day: 1, on: true, from: '11:00', to: '23:00' },
  { day: 2, on: true, from: '11:00', to: '23:00' },
  { day: 3, on: true, from: '11:00', to: '23:00' },
  { day: 4, on: true, from: '11:00', to: '23:30' },
  { day: 5, on: true, from: '11:00', to: '00:30' },
  { day: 6, on: false, from: '12:00', to: '23:00' },
];

/**
 * The sample restaurant is a legacy one: restaurants that existed before KAN-249 default to «پیک دکون»
 * (LOGHMECHI, D-207). Own-courier limits and the commission rate are admin data (D-221).
 */
export const settings: RestaurantSettings = {
  allowCash: true,
  allowExtras: true,
  etaMin: 30,
  etaMax: 45,
  acceptTimeoutSec: ACCEPT_TIMEOUT_SEC,
  deliveryProvider: 'LOGHMECHI',
  ownCourierFee: null,
  ownCourierRadiusKm: null,
  ownCourierLimits: { maxFee: 100_000, maxRadiusKm: 10 },
  commissionPercent: 12,
  cashEnabled: true,
  cashDisabledReason: null,
  fallbackToLoghmechi: true,
  ownCourierAvailableToday: true,
  ownCourierUnavailableUntil: null,
};

export const categories: MenuCategory[] = [
  { id: 'kebab', label: 'کباب‌ها', sort: 1 },
  { id: 'chelo', label: 'چلوخورش', sort: 2 },
  { id: 'side', label: 'پیش‌غذا و نوشیدنی', sort: 3 },
];

const opt = (id: string, name: string, price: number) => ({ id, name, price });
const extras: OptionGroup = {
  id: 'extra',
  title: 'افزودنی‌ها',
  required: false,
  max: 3,
  options: [opt('a', 'برنج اضافه', 45000), opt('b', 'کره', 10000), opt('c', 'نان سنگک', 15000)],
};
const drink: OptionGroup = {
  id: 'drink',
  title: 'نوشیدنی',
  required: false,
  max: 1,
  options: [opt('a', 'دوغ محلی', 25000), opt('b', 'نوشابه', 20000)],
};
const rice: OptionGroup = {
  id: 'size',
  title: 'نوع برنج',
  required: true,
  max: 1,
  options: [opt('a', 'چلو ساده', 0), opt('b', 'ته‌چین', 20000)],
};

const dish = (
  id: string,
  categoryId: string,
  name: string,
  price: number,
  discount: FoodDiscount | null,
  art: string,
  description: string,
  groups: OptionGroup[],
  available = true,
): Food => ({
  id,
  categoryId,
  name,
  price,
  discount,
  art,
  description,
  groups,
  available,
  photo: { status: id === 'm1' ? 'approved' : 'none' },
});

/** Sample festival (D-131): ends three days after the mock starts; the mock drops it once ended. */
const festivalEnds = new Date(Date.now() + 3 * 86_400_000).toISOString();

export const foods: Food[] = [
  dish(
    'm1',
    'kebab',
    'چلوکباب کوبیده',
    320000,
    { price: 285000, label: 'special', endsAt: null },
    'dk-kebab',
    'دو سیخ کوبیده‌ی گوسفندی با برنج ایرانی و گوجه کبابی',
    [rice, extras, drink],
  ),
  dish('m2', 'kebab', 'جوجه‌کباب با استخوان', 265000, null, 'dk-kebab', 'سینه و ران مرغ زعفرانی با برنج', [
    rice,
    drink,
  ]),
  dish(
    'm3',
    'kebab',
    'چلوکباب برگ',
    395000,
    { price: 355000, label: 'festival', endsAt: festivalEnds },
    'dk-kebab',
    'برگ گوسفندی ممتاز با برنج و کره',
    [rice, extras],
  ),
  dish('m4', 'chelo', 'قورمه‌سبزی', 240000, null, 'dk-stew', 'خورش سنتی با گوشت و لوبیا قرمز', [rice]),
  dish('m5', 'chelo', 'قیمه‌ی نثار', 255000, null, 'dk-stew', 'قیمه با زرشک و پسته', [rice], false),
  dish('m6', 'side', 'سالاد شیرازی', 45000, null, 'dk-salad', 'خیار، گوجه و پیاز', []),
  dish('m7', 'side', 'دوغ محلی', 25000, null, 'dk-drink', 'دوغ گازدار', []),
];

const item = (qty: number, name: string, optionsText: string, price: number) => ({
  qty,
  name,
  optionsText,
  price,
});

type Method = 'LOGHMECHI' | 'RESTAURANT' | 'PICKUP';
interface Seed {
  id: string;
  no: string;
  status: NonNullable<Order['status']>;
  min: number;
  name: string;
  area: string;
  phone: string;
  /** Delivery method snapshot of the order (D-207); omitted = LOGHMECHI (legacy). */
  method?: Method;
  deliveryFee?: number;
  /** Full number the server holds; sent only for an active own-courier order (D-211). */
  phoneFull?: string;
  address?: string;
  /** Row of contract/finance-examples.json with this order's server finance numbers. */
  finance?: string;
  items: ReturnType<typeof item>[];
  note?: string;
  payment: 'online' | 'cash';
  prep?: number;
  courier?: { name: string; statusText: string };
  reason?: string;
}

const SEEDS: Seed[] = [
  {
    id: 'o1',
    no: '1248',
    status: 'new',
    min: 0,
    name: 'سارا احمدی',
    area: 'شهرضا، خیابان امام',
    phone: '0913•••4567',
    items: [item(2, 'چلوکباب کوبیده', 'ته‌چین · دوغ محلی', 570000), item(1, 'سالاد شیرازی', '', 45000)],
    note: 'لطفاً کباب‌ها را پخته‌تر بیاورید.',
    payment: 'online',
  },
  {
    id: 'o2',
    no: '1247',
    status: 'new',
    min: 2,
    name: 'رضا کریمی',
    area: 'شهرضا، بلوار ولیعصر',
    phone: '0912•••1102',
    items: [item(1, 'جوجه‌کباب با استخوان', 'چلو ساده', 265000)],
    payment: 'cash',
  },
  {
    id: 'o3',
    no: '1246',
    status: 'prep',
    min: 9,
    name: 'نگار حسینی',
    area: 'شهرضا، خیابان شهید رجایی',
    phone: '0935•••7721',
    items: [item(3, 'چلوکباب برگ', 'چلو ساده', 1185000)],
    payment: 'online',
    prep: 25,
  },
  {
    id: 'o4',
    no: '1245',
    status: 'ready',
    min: 24,
    name: 'علی موسوی',
    area: 'شهرضا، کوی امام رضا',
    phone: '0913•••9903',
    items: [item(1, 'قورمه‌سبزی', 'ته‌چین', 240000), item(1, 'دوغ محلی', '', 25000)],
    payment: 'cash',
    prep: 20,
    courier: { name: 'حسین جعفری', statusText: 'در راه رستوران · 3 دقیقه' },
  },
  {
    id: 'o5',
    no: '1244',
    status: 'way',
    min: 31,
    name: 'مریم صادقی',
    area: 'شهرضا، خیابان مطهری',
    phone: '0911•••3348',
    items: [item(2, 'چلوکباب کوبیده', 'چلو ساده', 570000)],
    payment: 'online',
    prep: 20,
    courier: { name: 'محمد نادری', statusText: 'در مسیر مشتری' },
  },
  {
    id: 'o6',
    no: '1243',
    status: 'done',
    min: 95,
    name: 'پریسا قاسمی',
    area: 'شهرضا، خیابان امام',
    phone: '0913•••5501',
    items: [item(1, 'جوجه‌کباب با استخوان', '', 265000)],
    payment: 'online',
    prep: 20,
  },
  {
    id: 'o7',
    no: '1242',
    status: 'rejected',
    min: 130,
    name: 'امیر یزدانی',
    area: 'شهرضا، شهرک صنعتی',
    phone: '0919•••2087',
    items: [item(1, 'قیمه‌ی نثار', '', 255000)],
    payment: 'online',
    reason: 'مواد اولیه تمام شده',
  },
];

/**
 * Orders for every method and payment, finance numbers straight from contract/finance-examples.json
 * (food 500,000). Own-courier ones were placed before the restaurant switched to «پیک دکون»: every order
 * keeps its own snapshot (D-207).
 */
const FINANCE_NAMES = ['کیان مرادی', 'الهام سلیمانی', 'یاسر فرهادی', 'مینا رستمی'];
const FINANCE_ORDERS: Seed[] = FINANCE_EXAMPLES.map((row, i) => ({
  id: `f${i + 1}`,
  no: String(1330 - i), // distinct from the history numbers (1241 down to 1224)
  status: 'done',
  // Older than the 7-day history chip, so the default history page stays short.
  min: 60 * 24 * 8 + i * 60 * 24 * 2,
  name: FINANCE_NAMES[i % FINANCE_NAMES.length],
  area: 'شهرضا، خیابان امام',
  phone: '0913•••2288',
  method: row.fulfillmentType === 'PICKUP' ? 'PICKUP' : (row.deliveryProvider ?? 'LOGHMECHI'),
  deliveryFee: row.deliveryFee,
  items: [item(2, 'چلوکباب کوبیده', 'ته‌چین', row.itemsTotal)],
  payment: row.payMethod,
  prep: 20,
  finance: row.id,
}));

/** Active own-courier and pickup orders (default demo since KAN-262: the panel follows `allowedActions`). */
const METHOD_ORDERS: Seed[] = [
  {
    id: 'o8',
    no: '1249',
    status: 'prep',
    min: 12,
    name: 'حامد کیانی',
    area: 'شهرضا، خیابان طالقانی',
    phone: '0913•••4410',
    phoneFull: '09131234410',
    address: 'شهرضا، خیابان طالقانی، کوچه‌ی 9، پلاک 21',
    method: 'RESTAURANT',
    deliveryFee: 30000,
    items: [item(1, 'چلوکباب برگ', 'چلو ساده', 395000)],
    payment: 'cash',
    prep: 20,
  },
  {
    id: 'o9',
    no: '1250',
    status: 'way',
    min: 35,
    name: 'شیما ابراهیمی',
    area: 'شهرضا، کوی فرهنگیان',
    phone: '0912•••7731',
    phoneFull: '09125557731',
    address: 'شهرضا، کوی فرهنگیان، بلوک 4، واحد 2',
    method: 'RESTAURANT',
    deliveryFee: 30000,
    items: [item(2, 'جوجه‌کباب با استخوان', 'چلو ساده', 530000)],
    payment: 'online',
    prep: 20,
  },
  {
    id: 'o10',
    no: '1251',
    status: 'new',
    min: 1,
    name: 'بابک نیک‌نام',
    area: 'مراجعهٔ حضوری',
    phone: '0935•••6120',
    method: 'PICKUP',
    deliveryFee: 0,
    items: [item(1, 'قورمه‌سبزی', 'چلو ساده', 240000)],
    payment: 'cash',
  },
  {
    id: 'o11',
    no: '1252',
    status: 'ready',
    min: 22,
    name: 'فرزانه داوری',
    area: 'مراجعهٔ حضوری',
    phone: '0919•••3305',
    method: 'PICKUP',
    deliveryFee: 0,
    items: [item(1, 'چلوکباب کوبیده', 'چلو ساده', 320000)],
    payment: 'online',
    prep: 15,
  },
];

/** Server rule (D-208, OrderAction): the actions allowed for this order now, per method and status. */
export function allowedActions(o: Order): OrderAction[] {
  const dokoon = o.fulfillmentType === 'DELIVERY' && o.deliveryProvider === 'LOGHMECHI';
  const own = o.fulfillmentType === 'DELIVERY' && o.deliveryProvider === 'RESTAURANT';
  const a: OrderAction[] = [];
  switch (o.status) {
    case 'new':
      a.push('accept', 'reject');
      break;
    case 'prep':
      a.push('ready', 'extend', 'reject');
      // Rescue with a Dokoon courier (D-249): own-courier delivery before «در مسیر».
      if (own) a.push('request_loghmechi_courier');
      break;
    case 'ready':
      a.push('handover');
      break;
    case 'way':
      if (own) a.push('deliver');
      break;
  }
  if (dokoon && o.courier && (o.status === 'ready' || o.status === 'way')) a.push('call_courier');
  if (o.recipient?.phoneFull) a.push('call_customer');
  return a;
}

/** The customer's full number is shown only for an own-courier order between acceptance and the end (D-211). */
export const revealsPhone = (o: Order) =>
  o.fulfillmentType === 'DELIVERY' &&
  o.deliveryProvider === 'RESTAURANT' &&
  (o.status === 'prep' || o.status === 'ready' || o.status === 'way');

/** Older history (spread over ~30 days) so infinite scroll and the date chips have something to show. */
const HISTORY_NAMES = ['حمید رحیمی', 'لیلا کاظمی', 'بهروز اکبری', 'سمیه نوروزی', 'کاوه شریفی', 'نرگس جلالی'];
const HISTORY: Seed[] = Array.from({ length: 18 }, (_, i) => ({
  id: `h${i + 1}`,
  no: String(1241 - i),
  status: i % 7 === 3 ? 'cancelled' : 'done',
  min: 60 * 26 + i * 60 * 40,
  name: HISTORY_NAMES[i % HISTORY_NAMES.length],
  area: 'شهرضا، خیابان امام',
  phone: `0913•••${String(1000 + i * 37).slice(-4)}`,
  items: [
    item(1 + (i % 3), i % 2 ? 'چلوکباب کوبیده' : 'جوجه‌کباب با استخوان', 'چلو ساده', (1 + (i % 3)) * 265000),
  ],
  payment: i % 3 ? 'online' : 'cash',
  prep: 20,
  reason: i % 7 === 3 ? 'رستوران شلوغ است' : undefined,
}));

/** Server-side extras of an order the API never sends as such (full phone, full address). */
export interface OrderSecrets {
  phoneFull?: string;
  address?: string;
}
export const orderSecrets: Record<string, OrderSecrets> = Object.fromEntries(
  [...METHOD_ORDERS].map((s) => [s.id, { phoneFull: s.phoneFull, address: s.address }]),
);

export function seedOrders(now: number): Order[] {
  const seeds = [...METHOD_ORDERS, ...SEEDS, ...FINANCE_ORDERS, ...HISTORY];
  return seeds.map((s) => {
    const placed = now - s.min * MIN;
    const total = s.items.reduce((a, x) => a + x.price, 0);
    const method = s.method ?? 'LOGHMECHI';
    const delivery = method !== 'PICKUP';
    return {
      fulfillmentType: delivery ? ('DELIVERY' as const) : ('PICKUP' as const),
      deliveryProvider: delivery ? method : null,
      deliveryFee: s.deliveryFee ?? (delivery ? 45000 : 0),
      ...(s.finance
        ? { finance: orderFinance(s.finance), grossTotal: financeExample(s.finance).grossTotal }
        : {}),
      id: s.id,
      no: s.no,
      status: s.status,
      placedAt: iso(placed),
      customerName: s.name,
      customerPhoneMasked: s.phone,
      areaText: s.area,
      items: s.items,
      note: s.note ?? '',
      foodsTotal: total,
      payment: s.payment,
      prepMinutes: s.prep ?? 0,
      ...(s.status === 'new' ? { acceptDeadline: iso(now + ACCEPT_TIMEOUT_SEC * 1000 - s.min * MIN) } : {}),
      ...(s.reason ? { rejectReason: s.reason } : {}),
      courier: method === 'LOGHMECHI' && s.courier ? { ...s.courier, canCall: false } : null,
    };
  });
}

/** A new incoming order for the live demo (mock WebSocket `order.created`). */
export function demoOrder(now: number, seq: number): Order {
  return {
    id: `n${seq}`,
    no: String(1248 + seq),
    status: 'new',
    fulfillmentType: 'DELIVERY',
    deliveryProvider: 'LOGHMECHI',
    deliveryFee: 45000,
    placedAt: iso(now),
    customerName: 'زهرا نوری',
    customerPhoneMasked: '0913•••6614',
    areaText: 'شهرضا، خیابان شریعتی',
    items: [item(2, 'چلوکباب کوبیده', 'ته‌چین', 570000), item(1, 'دوغ محلی', '', 25000)],
    note: 'بدون پیاز لطفاً',
    foodsTotal: 595000,
    payment: 'online',
    prepMinutes: 0,
    acceptDeadline: iso(now + ACCEPT_TIMEOUT_SEC * 1000),
    courier: null,
  };
}

const report = (
  period: string,
  revenue: number,
  orders: number,
  avgOrder: number,
  avgPrepMinutes: number,
  chart: [string, number][],
  topFoods: [string, number][],
  deltas: [string, string, string, string],
): Report => ({
  period,
  revenue,
  orders,
  avgOrder,
  avgPrepMinutes,
  deltas: { revenue: deltas[0], orders: deltas[1], avgOrder: deltas[2], avgPrepMinutes: deltas[3] },
  chart: chart.map(([label, value]) => ({ label, value })),
  topFoods: topFoods.map(([name, qty]) => ({ name, qty })),
});

export const reports: Record<'today' | 'week' | 'month', Report> = {
  today: report(
    'today',
    4850000,
    17,
    285000,
    22,
    [
      ['11', 2],
      ['12', 5],
      ['13', 9],
      ['14', 4],
      ['15', 2],
      ['16', 1],
      ['17', 2],
      ['18', 5],
      ['19', 8],
      ['20', 6],
    ],
    [
      ['چلوکباب کوبیده', 9],
      ['جوجه‌کباب با استخوان', 5],
      ['چلوکباب برگ', 3],
    ],
    ['12% بیشتر از دیروز', '2 سفارش بیشتر', 'مشابه دیروز', '3 دقیقه سریع‌تر'],
  ),
  week: report(
    'week',
    31200000,
    112,
    278000,
    24,
    [
      ['ش', 14],
      ['ی', 15],
      ['د', 12],
      ['س', 17],
      ['چ', 19],
      ['پ', 22],
      ['ج', 13],
    ],
    [
      ['چلوکباب کوبیده', 58],
      ['چلوکباب برگ', 29],
      ['جوجه‌کباب با استخوان', 27],
    ],
    ['8% بیشتر از هفته‌ی قبل', '9 سفارش بیشتر', '2% کمتر', 'مشابه هفته‌ی قبل'],
  ),
  month: report(
    'month',
    128400000,
    463,
    277000,
    23,
    [
      ['هفته 1', 98],
      ['هفته 2', 112],
      ['هفته 3', 121],
      ['هفته 4', 132],
    ],
    [
      ['چلوکباب کوبیده', 231],
      ['چلوکباب برگ', 120],
      ['قورمه‌سبزی', 98],
    ],
    ['5% بیشتر از ماه قبل', '24 سفارش بیشتر', 'مشابه ماه قبل', '1 دقیقه سریع‌تر'],
  ),
};

/**
 * Settlements as the server's settlement job makes them (D-209, D-210): the sum of each order's finance
 * row of contract/finance-examples.json. The mock never applies a commission rate itself.
 */
type Counts = Partial<Record<string, number>>;
function settlement(
  id: string,
  title: string,
  status: 'open' | 'pending' | 'paid',
  counts: Counts,
  paidDaysAgo: number | null,
  now: number,
  debtCarriedIn = 0,
): Settlement {
  const rows = Object.entries(counts).map(([rowId, n]) => ({ r: financeExample(rowId), n: n ?? 0 }));
  const sum = (pick: (r: ReturnType<typeof financeExample>) => number, only?: 'online' | 'cash') =>
    rows.filter(({ r }) => !only || r.payMethod === only).reduce((a, { r, n }) => a + pick(r) * n, 0);
  const net = sum((r) => r.restaurantDue) - debtCarriedIn;
  return {
    id,
    title,
    status,
    onlineSales: sum((r) => r.grossTotal, 'online'),
    cashSales: sum((r) => r.grossTotal, 'cash'),
    // Every fixture row stores the same rate; the settlement shows the rate of its orders.
    commissionPercent: rows[0].r.commissionRate,
    commissionAmount: sum((r) => r.commission),
    grossTotal: sum((r) => r.grossTotal),
    loghmechiCourierFees: sum((r) => r.loghmechiCourierFee),
    cashReceivedByRestaurant: sum((r) => r.cashReceivedByRestaurant),
    adjustments: 0,
    debtCarriedIn,
    debtCarriedOut: net < 0 ? -net : 0,
    net,
    netKind: net > 0 ? 'due' : net < 0 ? 'debt' : 'zero',
    netPayable: net > 0 ? net : 0,
    shebaMasked: profile.shebaMasked,
    ...(paidDaysAgo === null ? {} : { paidAt: iso(now - paidDaysAgo * 24 * 60 * MIN) }),
  };
}

/** The open week holds exactly the f1..f8 orders above (one per fixture row). */
const OPEN_WEEK: Counts = Object.fromEntries(FINANCE_EXAMPLES.map((r) => [r.id, 1]));
const WEEK_S2: Counts = {
  'loghmechi-courier': 40,
  'cash-loghmechi-courier': 12,
  pickup: 10,
  'cash-pickup': 3,
};
const WEEK_S3: Counts = {
  'loghmechi-courier': 35,
  'cash-loghmechi-courier': 10,
  pickup: 8,
  'cash-pickup': 2,
  'restaurant-courier': 4,
  'cash-restaurant-courier': 2,
};

export const seedSettlements = (now: number): Settlement[] => [
  settlement('s1', 'هفته‌ی جاری', 'open', OPEN_WEEK, null, now),
  settlement('s2', 'هفته‌ی 4 آبان', 'paid', WEEK_S2, 9, now),
  settlement('s3', 'هفته‌ی 28 مهر', 'paid', WEEK_S3, 16, now),
];

/**
 * Debt to Dokoon now (D-210, D-219): the cash the restaurant itself received this week (own courier and
 * pickup, the negative `restaurantDue` rows) until the next settlement offsets it. Cap and warning level are
 * admin data. localStorage `dk-mock-debt` (toman) sets the balance to see the warning/cap states.
 */
export const financeDue = (rowId: string) => financeExample(rowId).restaurantDue;
export const DEBT_CAP = 3_000_000;
export const DEBT_WARN_AT = 2_400_000;
export function seedDebt(now: number): DebtBalance {
  let outstanding = FINANCE_EXAMPLES.filter((r) => r.restaurantDue < 0).reduce(
    (a, r) => a - r.restaurantDue,
    0,
  );
  try {
    const forced = Number(globalThis.localStorage?.getItem('dk-mock-debt'));
    if (Number.isInteger(forced) && forced > 0) outstanding = forced;
  } catch {
    /* ignore */
  }
  const s2 = WEEK_S2;
  const offsetS2 = Object.entries(s2).reduce((a, [id, n]) => {
    const due = financeExample(id).restaurantDue;
    return due < 0 ? a - due * (n ?? 0) : a;
  }, 0);
  return debtState(outstanding, [{ settlementId: 's2', amount: offsetS2, at: iso(now - 9 * 24 * 60 * MIN) }]);
}
/** Level and cash state follow the balance (server rule, D-219). */
export function debtState(outstanding: number, lastOffsets: DebtBalance['lastOffsets'] = []): DebtBalance {
  const capped = outstanding >= DEBT_CAP;
  return {
    outstanding,
    cap: DEBT_CAP,
    warnAt: DEBT_WARN_AT,
    level: capped ? 'capped' : outstanding >= DEBT_WARN_AT ? 'warn' : 'ok',
    cashDisabled: capped,
    cashDisabledReason: capped ? 'DEBT_CAP' : null,
    lastOffsets,
  };
}

// ---- support (D-212, D-220): admin data served by the mock server ----
export const supportBase = {
  phone: '03153000000',
  restaurantPriorityPhone: '03153000001',
  workingHours: SAMPLE_HOURS,
  activeOrderGraceMinutes: 15,
  attachments: SAMPLE_ATTACHMENTS,
};
export const ticketReasons: TicketReasonData[] = [
  { code: 'order', label: 'مشکل یک سفارش', orderRequired: true },
  { code: 'settlement', label: 'تسویه و مالی' },
  { code: 'menu', label: 'منو و غذاها' },
  { code: 'account', label: 'حساب کاربری' },
  { code: 'other', label: 'سایر' },
];
export const faq = [
  {
    q: `کمیسیون ${BRAND.name} چطور حساب می‌شود؟`,
    a: 'کمیسیون غذا فقط از مبلغ غذاها برداشته می‌شود. اگر پیک خودتان می‌فرستد، کمیسیون پیک جدا از هزینه‌ی ارسال کم می‌شود. عدد دقیق هر سفارش در جزئیات آن آمده است.',
  },
  {
    q: 'پول نقدی که خودم گرفته‌ام چه می‌شود؟',
    a: `سهم ${BRAND.name} از آن در تسویه‌ی بعدی کم می‌شود. اگر بدهی به سقف برسد، پرداخت نقدی موقتاً بسته می‌شود.`,
  },
  {
    q: 'اگر پیک خودم امروز نیست چه کنم؟',
    a: `کلید «پیک خودم امروز در دسترس نیست» را در صفحه‌ی «شروع شیفت» یا بالای صفحه روشن کنید؛ تا نیمه‌شب سفارش‌های جدید با پیک ${BRAND.name} ارسال می‌شوند (یا فقط حضوری، اگر «جایگزینی با پیک ${BRAND.name}» را خاموش کرده باشید). سفارش‌های در جریان تغییر نمی‌کنند.`,
  },
  {
    q: `درخواست پیک ${BRAND.name} برای سفارشی که پذیرفته‌ام چه هزینه‌ای دارد؟`,
    a: `مبلغ مشتری تغییر نمی‌کند. هزینه‌ی ارسالی که مشتری داده به ${BRAND.name} می‌رسد و اگر هزینه‌ی پیک ${BRAND.name} بیشتر بود، مابه‌التفاوت از تسویه‌ی بعدی شما کم می‌شود. عدد دقیق را قبل از تأیید در پنجره‌ی هشدار می‌بینید.`,
  },
  {
    q: 'روش ارسال را کجا عوض کنم؟',
    a: 'در «تنظیمات سفارش» بخش «روش ارسال». تغییر فقط روی سفارش‌های جدید اعمال می‌شود.',
  },
];
export const OWNER = 'rest-zagros';
export const seedTickets = (now: number): StoredTicket[] => [
  seedTicket(OWNER, {
    id: 'tk-r1',
    number: '5021',
    requesterRole: 'RESTAURANT',
    orderId: 'h1',
    orderNumber: '1241',
    reasonCode: 'order',
    reasonLabel: 'مشکل یک سفارش',
    priority: 'NORMAL',
    createdAt: new Date(now - 2 * 24 * 60 * MIN).toISOString(),
    text: 'پیک دیر رسید و مشتری غذا را سرد تحویل گرفت.',
    reply: 'پیگیری شد؛ به پیک تذکر داده شد. از گزارش شما ممنونیم.',
    minutesAgo: 2 * 24 * 60,
    now,
  }),
  seedTicket(OTHER_OWNER, {
    id: 'tk-r-other',
    number: '5020',
    requesterRole: 'RESTAURANT',
    orderId: null,
    orderNumber: null,
    reasonCode: 'other',
    reasonLabel: 'سایر',
    priority: 'NORMAL',
    createdAt: new Date(now - 3 * 24 * 60 * MIN).toISOString(),
    text: 'تیکت رستوران دیگر',
    minutesAgo: 3 * 24 * 60,
    now,
  }),
];

export const seedNotifications = (now: number): Notification[] => [
  {
    id: 'n1',
    title: 'واریز تسویه انجام شد',
    text: 'مبلغ 27,100,000 تومان به حساب شما واریز شد.',
    createdAt: iso(now - 24 * 60 * MIN),
    unread: true,
  },
  {
    id: 'n2',
    title: 'غذای جدید تأیید شد',
    text: 'قیمت و تصویر «چلوکباب برگ» در اپ مشتری نمایش داده می‌شود.',
    createdAt: iso(now - 2 * 24 * 60 * MIN),
    unread: true,
  },
  {
    id: 'n3',
    title: 'به‌روزرسانی قوانین',
    text: 'قوانین تسویه‌حساب رستوران‌ها به‌روز شد.',
    createdAt: iso(now - 7 * 24 * 60 * MIN),
    unread: false,
  },
];

/** Smallest valid one-page PDF for the invoice download. */
export const INVOICE_PDF =
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
  '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 226 400]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n';
