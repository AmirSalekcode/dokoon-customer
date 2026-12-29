// k6 backend scenarios for the courier app (KAN-106, D-144).
//
//   PROFILE=full  (default): the target load — 500 online couriers holding the live offers socket, their
//                 location pings (one per courier every 10 s, the tracker's shortest interval), courier REST,
//                 and the offer race: 20 couriers accept the SAME offer at the same moment, 30 offers in a
//                 row. Exactly one courier may win each offer (courier rule 4: acceptance is atomic on the
//                 server); everyone else must get 409. Run ONLY against the backend's staging.
//   PROFILE=smoke: a few VUs for a few seconds; CI runs it on perf/backend/mock-server.mjs so the script
//                 itself never rots. It proves nothing about capacity.
//
//   k6 run -e PROFILE=smoke -e BASE_URL=http://127.0.0.1:4020/v1 perf/backend/courier.js
//   k6 run -e BASE_URL=https://staging-api.../v1 -e TOKENS=<t1,t2,…> -e OFFER_IDS=<o1,o2,…> perf/backend/courier.js
//
// The live socket and its ticket (`POST /c/stream/ticket`, `wss://…/v1/c/stream`) are our proposal in
// docs/contract-notes.md 33 — not in the contract yet. The script signs in like the Android app (bearer
// token + `X-Loghmechi-Client: courier-android`, contract-notes 30); the web uses an HttpOnly cookie instead.
//
// Env: BASE_URL (…/v1), WS_URL (default: BASE_URL with ws(s)://…/c/stream),
//      TOKENS (comma list of staging courier tokens; each racer uses a different one when there are enough),
//      OFFER_IDS (comma list of open offers on staging for the race; default: generated ids the mock accepts),
//      RACERS, WS_HOLD (seconds each socket stays open), DURATION (default smoke 6s / full 5m),
//      OFFER_TTL_SEC (an offer's answer window, 30 s: `expiresAt − TTL` = when it was sent).
import http from 'k6/http';
import ws from 'k6/ws';
import { check, sleep } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';
import exec from 'k6/execution';
import { uuidv4 } from 'https://jslib.k6.io/k6-utils/1.4.0/index.js';

const PROFILE = __ENV.PROFILE || 'full';
const SMOKE = PROFILE === 'smoke';
const BASE_URL = (__ENV.BASE_URL || 'http://127.0.0.1:4020/v1').replace(/\/$/, '');
const WS_URL = __ENV.WS_URL || `${BASE_URL.replace(/^http/, 'ws')}/c/stream`;
const DURATION = __ENV.DURATION || (SMOKE ? '6s' : '5m');
const WS_HOLD = Number(__ENV.WS_HOLD || (SMOKE ? 4 : 60));
const OFFER_TTL_MS = Number(__ENV.OFFER_TTL_SEC || 30) * 1000;

/** Target load (D-144). */
export const TARGET = { couriers: 500, locationEverySec: 10, racers: 20, raceOffers: 30, restVus: 50 };

const RACERS = Number(__ENV.RACERS || (SMOKE ? 5 : TARGET.racers));
/** Mock tokens carry a phone (`c-<x>-09…`); staging needs real ones in TOKENS. */
const TOKENS = (__ENV.TOKENS || '')
  .split(',')
  .map((t) => t.trim())
  .filter(Boolean);
const tokenFor = (n) =>
  TOKENS.length ? TOKENS[n % TOKENS.length] : `c-perf-0913${String(n % 10_000_000).padStart(7, '0')}`;
const OFFER_IDS = (__ENV.OFFER_IDS || '')
  .split(',')
  .map((t) => t.trim())
  .filter(Boolean);
const RACE_OFFERS = OFFER_IDS.length || (SMOKE ? 3 : TARGET.raceOffers);
/** Time between two race rounds; every racer fires at the start of its round. */
const ROUND_MS = SMOKE ? 1000 : 2000;

const wsConnected = new Rate('ws_connected');
const wsEvents = new Counter('ws_events');
/** Offer sent (expiresAt − TTL) → frame received on the phone (ms); assumes NTP-synced clocks on staging. */
const wsEventDelay = new Trend('ws_event_delay', true);
const acceptWon = new Counter('accept_won');
const acceptLost = new Counter('accept_lost');
const acceptUnexpected = new Counter('accept_unexpected');

export const options = {
  scenarios: {
    // Couriers come online over time: ramp up, then hold.
    live: {
      executor: 'ramping-vus',
      exec: 'live',
      startVUs: 0,
      stages: [
        { duration: SMOKE ? '1s' : '30s', target: SMOKE ? 3 : TARGET.couriers },
        { duration: DURATION, target: SMOKE ? 3 : TARGET.couriers },
      ],
    },
    location: {
      executor: 'constant-arrival-rate',
      exec: 'location',
      rate: SMOKE ? 5 : TARGET.couriers / TARGET.locationEverySec,
      timeUnit: '1s',
      duration: DURATION,
      preAllocatedVUs: SMOKE ? 2 : 50,
      maxVUs: SMOKE ? 5 : 200,
    },
    rest: {
      executor: 'constant-vus',
      exec: 'rest',
      vus: SMOKE ? 2 : TARGET.restVus,
      duration: DURATION,
    },
    race: {
      executor: 'per-vu-iterations',
      exec: 'race',
      vus: RACERS,
      iterations: RACE_OFFERS,
      maxDuration: `${Math.ceil((RACE_OFFERS * ROUND_MS) / 1000) + 30}s`,
    },
  },
  thresholds: {
    // Targets from courier/dokoon-courier-security-checklist.md (load section).
    'http_req_duration{scenario:rest}': ['p(95)<300'],
    'http_req_duration{scenario:location}': ['p(95)<300'],
    'http_req_duration{scenario:race}': ['p(95)<800'],
    ws_event_delay: ['p(95)<2000'],
    http_req_failed: ['rate<0.01'],
    ws_connected: ['rate>0.99'],
    // Atomic acceptance: exactly one winner per offer, every other racer gets 409, nothing else.
    accept_won: [`count==${RACE_OFFERS}`],
    accept_lost: [`count==${RACE_OFFERS * (RACERS - 1)}`],
    accept_unexpected: ['count==0'],
    checks: ['rate>0.99'],
  },
};

const headers = (token) => ({
  Authorization: `Bearer ${token}`,
  'Content-Type': 'application/json',
  'X-Loghmechi-Client': 'courier-android',
});

/** Shared start time of the race rounds, and the offers raced (generated per run for the mock). */
export function setup() {
  const run = uuidv4().slice(0, 8);
  return {
    raceStart: Date.now() + 3000,
    offers: OFFER_IDS.length ? OFFER_IDS : Array.from({ length: RACE_OFFERS }, (_, i) => `race-${run}-${i}`),
  };
}

/** An online courier: go online → ticket → socket held open, counting pushed offers. */
export function live() {
  const token = tokenFor(exec.vu.idInTest);
  http.put(`${BASE_URL}/c/status`, JSON.stringify({ online: true }), { headers: headers(token) });
  const t = http.post(`${BASE_URL}/c/stream/ticket`, null, { headers: headers(token) });
  const ticket = t.status === 200 ? t.json('ticket') : null;
  if (!check(t, { 'ticket 200': () => !!ticket })) {
    wsConnected.add(false);
    sleep(1);
    return;
  }
  let opened = false;
  const res = ws.connect(`${WS_URL}?ticket=${encodeURIComponent(ticket)}`, null, (socket) => {
    socket.on('open', () => (opened = true));
    socket.on('message', (msg) => {
      try {
        const m = JSON.parse(msg);
        if (!m.event) return;
        wsEvents.add(1);
        if (m.event !== 'offer.created') return;
        const sent = Date.parse((m.data && m.data.expiresAt) || '') - OFFER_TTL_MS;
        if (!Number.isNaN(sent)) wsEventDelay.add(Math.max(0, Date.now() - sent));
      } catch {
        /* not a JSON frame */
      }
    });
    socket.setTimeout(() => socket.close(), WS_HOLD * 1000);
  });
  check(res, { 'ws 101': (r) => r && r.status === 101 });
  // One sample per connection attempt, so the threshold can never pass with zero sockets.
  wsConnected.add(opened && res && res.status === 101);
}

/** One location ping (online couriers only; the tracker sends at most one per 10 s per courier). */
export function location() {
  const token = tokenFor(exec.scenario.iterationInTest % TARGET.couriers);
  const r = http.post(
    `${BASE_URL}/c/location`,
    JSON.stringify({
      lat: 32.0105 + Math.random() / 100,
      lng: 51.8664 + Math.random() / 100,
      at: new Date().toISOString(),
    }),
    { headers: headers(token) },
  );
  check(r, { 'location 204': (x) => x.status === 204 });
}

/** Courier REST while waiting for offers: profile, open offers, active order, today's earnings. */
export function rest() {
  const h = { headers: headers(tokenFor(exec.vu.idInTest)) };
  const rs = http.batch([
    ['GET', `${BASE_URL}/c/me`, null, h],
    ['GET', `${BASE_URL}/c/offers`, null, h],
    ['GET', `${BASE_URL}/c/orders/active`, null, h],
    ['GET', `${BASE_URL}/c/earnings?period=today`, null, h],
  ]);
  check(rs, { 'rest ok': (all) => all.every((r) => r.status === 200 || r.status === 204) });
  sleep(SMOKE ? 0.5 : 2);
}

/**
 * Round i: every racer waits for the same instant, then accepts offer i. 200 = this courier won,
 * 409 = someone else did (expected for all but one).
 */
export function race({ raceStart, offers }) {
  const round = exec.vu.iterationInScenario;
  const wait = raceStart + round * ROUND_MS - Date.now();
  if (wait > 0) sleep(wait / 1000);
  // Racers are VUs 1..RACERS of this scenario; each one is another courier.
  const token = tokenFor(10_000 + exec.vu.idInTest);
  const r = http.post(`${BASE_URL}/c/offers/${encodeURIComponent(offers[round])}/accept`, null, {
    headers: { ...headers(token), 'Idempotency-Key': uuidv4() },
    responseCallback: http.expectedStatuses(200, 409),
  });
  if (r.status === 200) acceptWon.add(1);
  else if (r.status === 409) acceptLost.add(1);
  else acceptUnexpected.add(1);
  check(r, { 'accept 200 or 409': (x) => x.status === 200 || x.status === 409 });
  // The winner gives the order back at once (allowed before pickup), so it is free for the next round.
  if (r.status === 200) {
    const orderId = r.json('id');
    const w = http.post(
      `${BASE_URL}/c/orders/${encodeURIComponent(orderId)}/withdraw`,
      JSON.stringify({ reason: 'perf-test' }),
      { headers: { ...headers(token), 'Idempotency-Key': uuidv4() } },
    );
    check(w, { 'withdraw 204': (x) => x.status === 204 });
  }
}
