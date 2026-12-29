import type {
  DebtBalance,
  DayHours,
  Food,
  MenuCategory,
  Notification,
  Order,
  RestaurantProfile,
  RestaurantSettings,
  Settlement,
} from '../api/types';
import { WHILE_ACTIVE } from '@/lib/support';
import * as D from './data';

/**
 * In-memory "server" for the restaurant mock (fresh on every page load, so demo times stay current).
 * Owns the order state machine so handlers and the mock WebSocket share one truth.
 */
export interface PanelMockDb {
  profile: RestaurantProfile;
  orders: Order[];
  categories: MenuCategory[];
  foods: Food[];
  hours: DayHours[];
  settings: RestaurantSettings;
  settlements: Settlement[];
  notifications: Notification[];
  debt: DebtBalance;
  /** Idempotency-Key → result of a debt payment (a repeated key returns the first result). */
  debtPayments: Record<string, { amount: number; redirectUrl: string; expiresAt: string }>;
  /** Idempotency-Key of an order transition → order id (replays answer 200 with the current order). */
  transitions: Record<string, string>;
  docsUploaded: string[];
  /** phone → ms epoch of the last OTP request (429 inside the resend window). */
  otpSentAt: Record<string, number>;
  /** phone → status after a registration submitted in this page session (demo). */
  registrations: Record<string, 'pending'>;
  seq: number;
}

const clone = <T>(v: T): T => structuredClone(v);
/** Orders whose cash entry was already written (the server's entry is idempotent per order). */
const debited = new Set<string>();

function fresh(now = Date.now()): PanelMockDb {
  debited.clear();
  const debt = D.seedDebt(now);
  const settings = cashState(clone(D.settings), debt);
  // Dev switch: localStorage `dk-mock-provider` = "none" → a restaurant that has not chosen a method (KAN-261).
  try {
    if (globalThis.localStorage?.getItem('dk-mock-provider') === 'none') settings.deliveryProvider = null;
  } catch {
    /* storage blocked: keep the seed */
  }
  return {
    profile: clone(D.profile),
    orders: D.seedOrders(now),
    categories: clone(D.categories),
    foods: clone(D.foods),
    hours: clone(D.hours),
    settings,
    settlements: D.seedSettlements(now),
    notifications: D.seedNotifications(now),
    debt,
    debtPayments: {},
    transitions: {},
    docsUploaded: [],
    otpSentAt: {},
    registrations: {},
    seq: 0,
  };
}

export let db = fresh();

/** Tests: start every case from the seed data. */
export function resetPanelMockDb() {
  db = fresh();
  endedAt.clear();
}

export type Transition =
  'accept' | 'reject' | 'ready' | 'ship' | 'handover' | 'extend' | 'cancel' | 'delivered';

/** Server-side order state machine (contract: invalid transition → 409). */
export function transition(
  order: Order,
  action: Transition,
  arg: { prepMinutes?: number; addMinutes?: number; reason?: string } = {},
): { ok: true } | { ok: false; code: 'ALREADY_ANSWERED' | 'INVALID_TRANSITION' } {
  const s = order.status;
  const answered = s !== 'new';
  // Method rules (D-208): delivered exists only for the restaurant's own courier.
  if (
    (action === 'ready' || action === 'handover' || action === 'delivered') &&
    !D.allowedActions(order).includes(action === 'delivered' ? 'deliver' : action)
  )
    return { ok: false, code: 'INVALID_TRANSITION' };
  switch (action) {
    case 'accept':
      if (answered) return { ok: false, code: 'ALREADY_ANSWERED' };
      order.status = 'prep';
      order.prepMinutes = arg.prepMinutes;
      delete order.acceptDeadline;
      return { ok: true };
    case 'reject':
      if (answered) return { ok: false, code: 'ALREADY_ANSWERED' };
      order.status = 'rejected';
      order.rejectReason = arg.reason;
      delete order.acceptDeadline;
      return { ok: true };
    case 'cancel':
      if (s !== 'prep') return { ok: false, code: 'INVALID_TRANSITION' };
      order.status = 'cancelled';
      endedAt.set(order.id!, Date.now());
      order.rejectReason = arg.reason;
      return { ok: true };
    case 'extend':
      if (s !== 'prep') return { ok: false, code: 'INVALID_TRANSITION' };
      order.prepMinutes = (order.prepMinutes ?? 0) + (arg.addMinutes ?? 0);
      return { ok: true };
    case 'ready':
      order.status = 'ready';
      if (order.deliveryProvider === 'LOGHMECHI')
        order.courier = { name: 'حسین جعفری', statusText: 'در راه رستوران', canCall: false };
      return { ok: true };
    case 'delivered':
      return finish(order);
    case 'ship':
      if (order.deliveryProvider !== 'RESTAURANT' || (s !== 'prep' && s !== 'ready'))
        return { ok: false, code: 'INVALID_TRANSITION' };
      order.status = 'way';
      return { ok: true };
    case 'handover':
      if (order.fulfillmentType === 'PICKUP') return finish(order);
      order.status = 'way';
      if (order.deliveryProvider === 'RESTAURANT') return { ok: true };
      order.courier = {
        name: order.courier?.name ?? 'حسین جعفری',
        statusText: 'در مسیر مشتری',
        canCall: false,
      };
      return { ok: true };
  }
}

function finish(order: Order): { ok: true } {
  order.status = 'done';
  endedAt.set(order.id!, Date.now());
  // Cash the restaurant received becomes debt to Dokoon (finance module, idempotent per order, D-210).
  if (order.payment === 'cash') addDebtOf(order);
  return { ok: true };
}

/**
 * The server's own-courier/pickup cash entry: the order's commission (and nothing else) becomes debt.
 * Mock orders outside the finance fixture take the fixture row of their method (food 500,000), so the
 * mock never applies a rate itself.
 */
function addDebtOf(order: Order) {
  if (debited.has(order.id!)) return;
  debited.add(order.id!);
  const row = order.fulfillmentType === 'PICKUP' ? 'cash-pickup' : 'cash-restaurant-courier';
  const due = order.finance?.restaurantDue ?? D.financeDue(row);
  if (due < 0) setDebt(db.debt.outstanding - due);
}

/** Sets the balance; level and cash state follow it, and so does the restaurant's effective cash switch. */
export function setDebt(outstanding: number) {
  db.debt = D.debtState(Math.max(0, outstanding), db.debt.lastOffsets);
  db.settings = cashState(db.settings, db.debt);
}

/** Effective cash switch (server-owned, read-only for the restaurant): off by choice or at the debt cap. */
function cashState(s: RestaurantSettings, debt: DebtBalance): RestaurantSettings {
  return {
    ...s,
    cashEnabled: !!s.allowCash && !debt.cashDisabled,
    cashDisabledReason: debt.cashDisabled ? 'DEBT_CAP' : null,
  };
}

/** An order as the API sends it: allowed actions and the recipient (full phone only when D-211 allows). */
export function present(order: Order): Order {
  const secret = D.orderSecrets[order.id!] ?? {};
  const full = D.revealsPhone(order) && !!secret.phoneFull;
  const shown: Order = {
    ...order,
    recipient: {
      name: order.customerName ?? '',
      phone: full ? secret.phoneFull! : (order.customerPhoneMasked ?? ''),
      phoneFull: full,
      address: order.fulfillmentType === 'PICKUP' ? null : full ? (secret.address ?? null) : null,
      lat: null,
      lng: null,
    },
  };
  return { ...shown, allowedActions: D.allowedActions(shown), urgentCallUntil: urgentCallUntil(order) };
}

/** When an order ended in this mock session (delivered/cancelled); seeded history has none, so no urgent call. */
const endedAt = new Map<string, number>();

/** Server rule (KAN-271): open order = far future; after delivery/cancel = end + `activeOrderGraceMinutes`. */
function urgentCallUntil(order: Order): string | null {
  const s = order.status;
  if (s === 'new' || s === 'prep' || s === 'ready' || s === 'way') return WHILE_ACTIVE;
  const end = endedAt.get(order.id!);
  if (end === undefined || (s !== 'done' && s !== 'cancelled')) return null;
  return new Date(end + D.supportBase.activeOrderGraceMinutes * 60_000).toISOString();
}

/** New orders nobody answered before `acceptDeadline` expire (server rule); returns the expired ones. */
export function expireDue(now = Date.now()): Order[] {
  const due = db.orders.filter(
    (o) => o.status === 'new' && o.acceptDeadline && Date.parse(o.acceptDeadline) <= now,
  );
  for (const o of due) {
    o.status = 'expired';
    delete o.acceptDeadline;
  }
  return due;
}

/**
 * A new order is placed with the restaurant's method of the moment (D-207, D-248): own courier while it is
 * available; while «پیک خودم امروز در دسترس نیست» is on, a Dokoon courier (`fallbackToLoghmechi`, default) or
 * pickup only. A restaurant that never chose a method keeps the Dokoon-courier demo order.
 */
function forCurrentMethod(base: Order): Order {
  const s = db.settings;
  if (s.deliveryProvider !== 'RESTAURANT') return base;
  if (s.ownCourierAvailableToday !== false)
    return { ...base, deliveryProvider: 'RESTAURANT', deliveryFee: s.ownCourierFee ?? 0 };
  if (s.fallbackToLoghmechi !== false) return base;
  return {
    ...base,
    fulfillmentType: 'PICKUP',
    deliveryProvider: null,
    deliveryFee: 0,
    areaText: 'مراجعهٔ حضوری',
  };
}

/** Adds a new incoming order (live demo / tests). */
export function addIncomingOrder(now = Date.now()): Order {
  db.seq += 1;
  const order = forCurrentMethod(D.demoOrder(now, db.seq));
  db.orders.unshift(order);
  return order;
}

const TAB_STATUSES: Record<string, NonNullable<Order['status']>[]> = {
  new: ['new'],
  prep: ['prep'],
  ready_or_way: ['ready', 'way'],
  history: ['done', 'rejected', 'expired', 'cancelled'],
};
export const HISTORY_PAGE = 10;
/** Local calendar date (the panel's date chips send the restaurant's local dates). */
const localDate = (isoTime: string) => new Date(isoTime).toLocaleDateString('en-CA');

export function listOrders(q: {
  tab: string;
  cursor?: string | null;
  from?: string | null;
  to?: string | null;
  fulfillmentType?: string | null;
}) {
  const statuses = TAB_STATUSES[q.tab];
  if (!statuses) return null;
  let items = db.orders.filter(
    (o) => statuses.includes(o.status!) && (!q.fulfillmentType || o.fulfillmentType === q.fulfillmentType),
  );
  if (q.tab !== 'history') return { items: items.map(present) };
  items = items
    .filter((o) => (!q.from || localDate(o.placedAt!) >= q.from) && (!q.to || localDate(o.placedAt!) <= q.to))
    .sort((a, b) => Date.parse(b.placedAt!) - Date.parse(a.placedAt!));
  const start = q.cursor ? Number(q.cursor.replace(/^c/, '')) || 0 : 0;
  const page = items.slice(start, start + HISTORY_PAGE);
  const next = start + HISTORY_PAGE < items.length ? `c${start + HISTORY_PAGE}` : undefined;
  return { items: page.map(present), ...(next ? { nextCursor: next } : {}) };
}
