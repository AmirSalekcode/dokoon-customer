// Tiny stand-in backend for the k6 backend scenarios' CI smoke run (KAN-74, D-104). NOT the real API:
// it only answers the endpoints perf/backend/restaurant.js, courier.js (KAN-106) and perf/site/*.js (KAN-176)
// use, with contract-shaped
// JSON, plus a minimal RFC 6455 WebSocket at /v1/r/stream (`order.created` frames) and /v1/c/stream
// (`offer.created` frames). Real capacity numbers come only
// from running the same script against the backend's staging (BASE_URL / WS_URL).
//
//   node perf/backend/mock-server.mjs            (PORT defaults to 4020)
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { adminApi } from './admin-routes.mjs';

const PORT = Number(process.env.PORT || 4020);
const PREFIX = '/v1';
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

const json = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};
const order = (id, status = 'new') => ({
  id,
  no: String(1000 + (Number.parseInt(id.slice(-4), 16) % 9000)),
  status,
  placedAt: new Date().toISOString(),
  items: [{ name: 'چلوکباب کوبیده', qty: 1, price: 285000 }],
  total: 285000,
  payment: 'online',
});
const answered = new Set();
const empty = (res, status = 204) => {
  res.writeHead(status);
  res.end();
};

// ---- courier (KAN-106): the endpoints perf/backend/courier.js uses ----
const offer = (id) => ({
  id,
  rest: 'کبابی سنتی زاگرس',
  fromArea: 'خیابان امام',
  toArea: 'کوی ولیعصر',
  km: 2.4,
  kmToRest: 0.8,
  minutes: 14,
  earn: 48000,
  cash: false,
  expiresAt: new Date(Date.now() + 30_000).toISOString(),
});
/** offerId → `token|idempotency-key` of the courier who won it (first accept wins, atomically). */
const taken = new Map();
const tokenOf = (req) => req.headers.authorization?.replace(/^Bearer\s+/i, '') ?? '';

const courierRoutes = [
  [
    'POST',
    /^\/c\/stream\/ticket$/,
    (req, res) => json(res, 200, { ticket: `ct-${randomUUID()}`, expiresInSec: 30 }),
  ],
  ['PUT', /^\/c\/status$/, (req, res) => json(res, 200, { online: true })],
  ['POST', /^\/c\/location$/, (req, res) => empty(res)],
  [
    'GET',
    /^\/c\/me$/,
    (req, res) => json(res, 200, { id: 'c1', name: 'پیک نمونه', status: 'approved', docs: [] }),
  ],
  ['GET', /^\/c\/offers$/, (req, res) => json(res, 200, [offer(`o-${randomUUID().slice(0, 8)}`)])],
  ['GET', /^\/c\/orders\/active$/, (req, res) => empty(res)],
  [
    'GET',
    /^\/c\/earnings$/,
    (req, res) =>
      json(res, 200, {
        period: 'today',
        total: 480000,
        trips: 9,
        hours: 5,
        avg: 53000,
        balance: 1320000,
        cashHeld: 598000,
        chart: [],
      }),
  ],
  [
    'POST',
    /^\/c\/offers\/([\w-]+)\/accept$/,
    (req, res, m) => {
      // One winner per offer (courier rule 4); the winner's own retry (same key) gets the same answer.
      const me = `${tokenOf(req)}|${req.headers['idempotency-key'] ?? ''}`;
      const winner = taken.get(m[1]);
      if (winner && winner !== me) return json(res, 409, { code: 'OFFER_TAKEN', message: 'x' });
      taken.set(m[1], me);
      if (taken.size > 50_000) taken.clear();
      return json(res, 200, {
        id: `a-${m[1]}`,
        no: 4821,
        stage: 'toRest',
        rest: 'کبابی سنتی زاگرس',
        cash: false,
        earn: 48000,
        items: [],
      });
    },
  ],
  ['POST', /^\/c\/orders\/([\w-]+)\/withdraw$/, (req, res) => empty(res)],
];

// ---- public site (KAN-176): the endpoints perf/site/*.js use, with the web cookie session (D-150) ----
/** session id → csrf token. verify sets an HttpOnly session cookie and a readable dk_csrf (contract note 43). */
const sessions = new Map();
const cookiesOf = (req) =>
  Object.fromEntries(
    (req.headers.cookie ?? '')
      .split(';')
      .map((c) => c.trim().split('='))
      .filter(([k]) => k),
  );
/** The cookie session of a request, or null. */
const sessionOf = (req) => {
  const c = cookiesOf(req);
  return sessions.has(c.dk_session) ? { id: c.dk_session, csrf: sessions.get(c.dk_session) } : null;
};
const card = (i) => ({
  id: `r${i}`,
  name: `رستوران ${i}`,
  rating: 4.5,
  etaMin: 25,
  etaMax: 40,
  deliveryFee: 15000,
  open: true,
});
const food = (i) => ({ id: `f${i}`, restaurantId: 'r1', title: `غذای ${i}`, price: 185000, available: true });
const otpRequest = (req, res) => json(res, 200, { resendAfterSec: 60, codeLength: 4 });
const otpVerify = (req, res) => {
  const sid = randomUUID();
  const csrf = randomUUID();
  sessions.set(sid, csrf);
  if (sessions.size > 50_000) sessions.clear();
  res.setHeader('Set-Cookie', [
    `dk_session=${sid}; HttpOnly; SameSite=Lax; Path=/`,
    `dk_csrf=${csrf}; SameSite=Lax; Path=/`,
  ]);
  json(res, 200, { user: { id: 'u1', name: 'کاربر آزمایشی' }, isNew: false });
};

const siteRoutes = [
  ['POST', /^\/auth\/otp\/request$/, otpRequest],
  ['POST', /^\/auth\/otp\/verify$/, otpVerify],
  ['POST', /^\/r\/auth\/otp\/request$/, otpRequest],
  ['POST', /^\/r\/auth\/otp\/verify$/, otpVerify],
  ['GET', /^\/me$/, (req, res) => json(res, 200, { id: 'u1', name: 'کاربر آزمایشی' })],
  ['GET', /^\/home$/, (req, res) => json(res, 200, { banners: [], categories: [], sections: [] })],
  [
    'GET',
    /^\/restaurants$/,
    (req, res) =>
      json(res, 200, { items: Array.from({ length: 20 }, (_, i) => card(i + 1)), nextCursor: null }),
  ],
  ['GET', /^\/restaurants\/([\w-]+)$/, (req, res, m) => json(res, 200, card(m[1].replace(/^r/, '')))],
  [
    'GET',
    /^\/restaurants\/([\w-]+)\/menu$/,
    (req, res) => json(res, 200, [{ id: 'c1', title: 'غذای اصلی', foods: [food(1), food(2)] }]),
  ],
  [
    'GET',
    /^\/search\/suggestions$/,
    (req, res) => json(res, 200, { recent: [], popular: ['کباب', 'پیتزا'] }),
  ],
  ['GET', /^\/search$/, (req, res) => json(res, 200, { restaurants: [card(1)], foods: [] })],
  ['GET', /^\/addresses$/, (req, res) => json(res, 200, [{ id: 'a1', title: 'خانه', inZone: true }])],
  [
    'POST',
    /^\/checkout\/quote$/,
    (req, res) =>
      json(res, 200, {
        lines: [],
        itemsTotal: 185000,
        deliveryFee: 15000,
        total: 200000,
        payMethods: ['cash'],
      }),
  ],
  ['GET', /^\/r\/orders\/([\w-]+)$/, (req, res, m) => json(res, 200, order(m[1]))],
];
/** Paths that need a signed-in customer (bearer token from the apps, or the site's cookie session). */
const CUSTOMER_ONLY = /^\/(me|addresses|checkout\/quote)$/;

const routes = [
  [
    'POST',
    /^\/r\/stream\/ticket$/,
    (req, res) => json(res, 200, { ticket: `t-${randomUUID()}`, expiresInSec: 30 }),
  ],
  ['GET', /^\/r\/me$/, (req, res) => json(res, 200, { id: 'r1', name: 'رستوران نمونه', open: true })],
  [
    'GET',
    /^\/r\/orders$/,
    (req, res) =>
      json(res, 200, {
        items: Array.from({ length: 10 }, (_, i) => order(`o-${i.toString(16).padStart(4, '0')}`)),
        nextCursor: null,
      }),
  ],
  [
    'GET',
    /^\/r\/reports$/,
    (req, res) =>
      json(res, 200, {
        revenue: 4850000,
        orders: 17,
        avgOrder: 285000,
        avgPrepMinutes: 18,
        chart: [],
        topFoods: [],
      }),
  ],
  [
    'POST',
    /^\/orders$/,
    (req, res) => json(res, 201, { order: order(`o-${randomUUID().slice(0, 4)}`), payment: null }),
  ],
  [
    'POST',
    /^\/r\/orders\/([\w-]+)\/accept$/,
    (req, res, m) => {
      // Same Idempotency-Key → same answer; a different device answering again → 409 (D-96).
      const key = `${m[1]}:${req.headers['idempotency-key'] ?? ''}`;
      if (answered.has(m[1]) && !answered.has(key))
        return json(res, 409, { code: 'ALREADY_ANSWERED', message: 'x' });
      answered.add(m[1]);
      answered.add(key);
      if (answered.size > 50_000) answered.clear();
      return json(res, 200, order(m[1], 'prep'));
    },
  ],
];

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (url.pathname === '/healthz') return json(res, 200, { ok: true });
  if (!url.pathname.startsWith(PREFIX)) return json(res, 404, { code: 'NOT_FOUND' });
  const path = url.pathname.slice(PREFIX.length);
  if (adminApi(req, res, path, url)) return;
  const bearer = req.headers.authorization?.startsWith('Bearer ');
  const session = bearer ? null : sessionOf(req);
  const open = /^\/(r\/)?auth\/otp\//.test(path);
  if (
    !open &&
    !bearer &&
    !session &&
    (CUSTOMER_ONLY.test(path) || (path !== '/orders' && (path.startsWith('/r/') || path.startsWith('/c/'))))
  )
    return json(res, 401, { code: 'UNAUTHORIZED' });
  // Cookie session: every write must echo dk_csrf in X-CSRF-Token (D-150).
  if (session && req.method !== 'GET' && req.headers['x-csrf-token'] !== session.csrf)
    return json(res, 403, { code: 'CSRF_FAILED' });
  for (const [method, re, fn] of [...siteRoutes, ...routes, ...courierRoutes]) {
    const m = path.match(re);
    if (m && req.method === method) {
      req.resume();
      return req.on('end', () => fn(req, res, m));
    }
  }
  json(res, 404, { code: 'NOT_FOUND' });
});

/** One unmasked server→client text frame. */
function frame(text) {
  const data = Buffer.from(text);
  const len = data.length;
  const head = len < 126 ? Buffer.from([0x81, len]) : Buffer.from([0x81, 126, len >> 8, len & 0xff]);
  return Buffer.concat([head, data]);
}

server.on('upgrade', (req, socket) => {
  const url = new URL(req.url ?? '/', 'http://x');
  const key = req.headers['sec-websocket-key'];
  const ticket = url.searchParams.get('ticket') ?? '';
  const courier = url.pathname === `${PREFIX}/c/stream` && ticket.startsWith('ct-');
  const restaurant = url.pathname === `${PREFIX}/r/stream` && ticket.startsWith('t-');
  if (!key || !(courier || restaurant)) {
    socket.end('HTTP/1.1 401 Unauthorized\r\n\r\n');
    return;
  }
  const accept = createHash('sha1')
    .update(key + WS_GUID)
    .digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
  );
  const timer = setInterval(() => {
    socket.write(
      frame(
        JSON.stringify(
          courier
            ? { event: 'offer.created', data: offer(`o-${randomUUID().slice(0, 8)}`) }
            : { event: 'order.created', data: order(`o-${randomUUID().slice(0, 4)}`) },
        ),
      ),
    );
  }, 1000);
  socket.on('data', (buf) => {
    // Opcode 0x8 = close from the client: answer and end.
    if ((buf[0] & 0x0f) === 0x8) {
      socket.end(Buffer.from([0x88, 0]));
    }
  });
  const stop = () => clearInterval(timer);
  socket.on('close', stop);
  socket.on('error', stop);
});

server.listen({ port: PORT, host: '127.0.0.1', backlog: 4096 }, () =>
  console.log(`perf mock backend on http://127.0.0.1:${PORT}${PREFIX}`),
);
