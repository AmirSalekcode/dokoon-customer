// Stand-in admin API for the k6 admin scenarios' CI smoke run (KAN-238). NOT the real API: contract-shaped
// answers only, so the scripts can be proven. Real capacity numbers come only from running perf/admin/*.js against
// the backend's STAGING (K6_BASE_URL). Session = the admin cookie session (HttpOnly dk_admin_session + readable
// lc_csrf); every answer except sign-in needs the cookie.
import { randomUUID } from 'node:crypto';

const sessions = new Set();
const ADMIN_PASSWORD = 'k6-mock-password';
const ADMIN_CODE = '123456';

const cookieOf = (req) =>
  Object.fromEntries(
    (req.headers.cookie ?? '')
      .split(';')
      .map((c) => c.trim().split('='))
      .filter(([k]) => k),
  );
const reply = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};
const rows = (n, mk) => Array.from({ length: n }, (_, i) => mk(i + 1));

const liveOrder = (i) => ({
  id: `o${i}`,
  number: String(10000 + i),
  status: ['NEW', 'PREPARING', 'READY', 'ON_WAY'][i % 4],
  restaurantName: `رستوران ${(i % 20) + 1}`,
  stageSince: new Date(Date.now() - (i % 15) * 60_000).toISOString(),
  deliveryMethod: ['LOGHMECHI', 'RESTAURANT', 'PICKUP'][i % 3],
  total: 150000 + i * 1000,
});
const payment = (i) => ({
  id: `p${i}`,
  orderNumber: String(10000 + i),
  amount: 150000 + i * 1000,
  status: ['VERIFIED', 'PENDING', 'REFUNDED'][i % 3],
  createdAt: new Date(Date.now() - i * 60_000).toISOString(),
});
const orderRow = (i) => ({ ...liveOrder(i), phoneMasked: '0912***4567' });
const customer = (i) => ({ id: `c${i}`, name: `مشتری ${i}`, phoneMasked: '0912***4567', orders: i % 30 });
const audit = (i) => ({
  id: `L${i}`,
  action: 'ORDER_CANCELLED',
  at: new Date(Date.now() - i * 1000).toISOString(),
});

const page = (u, size, mk, total) => ({
  items: rows(Math.min(size, Number(u.searchParams.get('pageSize')) || size), mk),
  page: Number(u.searchParams.get('page')) || 1,
  total,
});

/** Returns true when it answered. */
export function adminApi(req, res, path, url) {
  if (!path.startsWith('/admin/')) return false;
  if (req.method === 'POST' && path === '/admin/auth/login') {
    req.resume();
    req.on('end', () => reply(res, 200, { challengeId: 'k6', resendAfterSec: 60, codeLength: 6 }));
    return true;
  }
  if (req.method === 'POST' && path === '/admin/auth/otp/verify') {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      let ok = false;
      try {
        ok = JSON.parse(body).code === ADMIN_CODE;
      } catch {
        /* bad json → 400 below */
      }
      if (!ok) return reply(res, 400, { code: 'OTP_INVALID' });
      const sid = randomUUID();
      sessions.add(sid);
      if (sessions.size > 50_000) sessions.clear();
      res.setHeader('Set-Cookie', [
        `dk_admin_session=${sid}; HttpOnly; SameSite=Lax; Path=/`,
        `lc_csrf=${randomUUID()}; SameSite=Lax; Path=/`,
      ]);
      reply(res, 200, { id: 'a1', name: 'k6', email: 'k6@example.test', role: 'super', city: null });
    });
    return true;
  }
  if (!sessions.has(cookieOf(req).dk_admin_session)) {
    reply(res, 401, { code: 'SESSION_EXPIRED' });
    return true;
  }
  if (req.method !== 'GET') {
    reply(res, 404, { code: 'NOT_FOUND' });
    return true;
  }
  const lists = {
    '/admin/orders/live': () => ({ items: rows(300, liveOrder), serverTime: new Date().toISOString() }),
    '/admin/settings/order-limits': () => ({
      paymentUnknownMin: 5,
      restaurantMin: 3,
      courierMin: 5,
      customerMin: 10,
    }),
    '/admin/payments': () => page(url, 50, payment, 200_000),
    '/admin/orders': () => page(url, 50, orderRow, 500_000),
    '/admin/customers': () => page(url, 50, customer, 300_000),
    '/admin/audit': () => page(url, 50, audit, 1_000_000),
  };
  const exp = path.match(/^\/admin\/exports\/([a-z][a-z-]{0,39})$/);
  if (exp) {
    reply(res, 200, {
      title: exp[1],
      columns: [
        { key: 'n', label: 'شماره', kind: 'text' },
        { key: 'phone', label: 'موبایل', kind: 'phone' },
        { key: 'amount', label: 'مبلغ', kind: 'money' },
      ],
      rows: rows(5000, (i) => [String(10000 + i), '0912***4567', 150000 + i]),
      truncated: false,
    });
    return true;
  }
  const f = lists[path];
  reply(res, f ? 200 : 404, f ? f() : { code: 'NOT_FOUND' });
  return true;
}

export const MOCK_ADMIN = { identifier: 'k6@example.test', password: ADMIN_PASSWORD, code: ADMIN_CODE };
