// Shared setup for the public site's k6 load scenarios (KAN-176, D-159).
//
// The real run targets the backend's STAGING only (release gate D-161): every address and account
// comes from env (GitHub secrets in .github/workflows/k6-site.yml), never from this repo:
//   K6_BASE_URL          API base, …/v1
//   K6_CUSTOMER_PHONE    test customer (comma list allowed: one per VU, spreads OTP rate limits)
//   K6_RESTAURANT_PHONE  test restaurant manager (panel-orders)
//   K6_OTP_CODE          the fixed OTP code staging accepts for these test numbers
//   K6_RESTAURANT_ID / K6_FOOD_ID / K6_ADDRESS_ID  optional; otherwise taken from the API in setup()
// Without K6_BASE_URL the scripts talk to the stand-in perf/backend/mock-server.mjs on loopback with its
// test accounts. That run (CI: `k6 run --vus 1 --iterations 1`) only proves the script works; it is
// never a load result.
//
// Session = the web cookie session (D-150, contract note 43): verify sets HttpOnly session cookies and
// a readable `dk_csrf`; every POST/PUT/PATCH/DELETE carries `X-CSRF-Token` = dk_csrf.
import http from 'k6/http';
import { check, fail } from 'k6';

export const MOCK = !__ENV.K6_BASE_URL;
export const BASE_URL = (__ENV.K6_BASE_URL || 'http://127.0.0.1:4020/v1').replace(/\/$/, '');

const list = (v) =>
  String(v || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

export const ACCOUNTS = {
  customers: list(__ENV.K6_CUSTOMER_PHONE || (MOCK ? '09120000000' : '')),
  restaurant: __ENV.K6_RESTAURANT_PHONE || (MOCK ? '09120000001' : ''),
  otpCode: __ENV.K6_OTP_CODE || (MOCK ? '1111' : ''),
};

/** Ramp 0 → 50 → 200 → 0 VUs; p95 < 500 ms, < 1% failed requests (KAN-176). */
export function siteOptions(extra = {}) {
  return {
    scenarios: {
      load: {
        executor: 'ramping-vus',
        startVUs: 0,
        stages: [
          { duration: __ENV.K6_RAMP || '1m', target: 50 },
          { duration: __ENV.K6_RAMP || '1m', target: 200 },
          { duration: __ENV.K6_HOLD || '3m', target: 200 },
          { duration: __ENV.K6_RAMP || '1m', target: 0 },
        ],
        gracefulRampDown: '30s',
      },
    },
    thresholds: {
      http_req_duration: ['p(95)<500'],
      http_req_failed: ['rate<0.01'],
      checks: ['rate>0.99'],
      ...extra,
    },
  };
}

export const json = { 'Content-Type': 'application/json' };

/** OTP login against `${BASE_URL}${prefix}/auth/otp/*`; returns the session cookies and the CSRF token. */
export function login(prefix, phone, code = ACCOUNTS.otpCode) {
  if (!phone || !code) fail('no test account: set K6_CUSTOMER_PHONE / K6_RESTAURANT_PHONE and K6_OTP_CODE');
  const req = http.post(`${BASE_URL}${prefix}/auth/otp/request`, JSON.stringify({ phone }), {
    headers: json,
    tags: { name: `${prefix}/auth/otp/request` },
  });
  check(req, { 'otp request 200': (r) => r.status === 200 });
  const res = http.post(`${BASE_URL}${prefix}/auth/otp/verify`, JSON.stringify({ phone, code }), {
    headers: json,
    tags: { name: `${prefix}/auth/otp/verify` },
  });
  const cookies = {};
  for (const [name, values] of Object.entries(res.cookies || {})) {
    if (values && values.length) cookies[name] = values[0].value;
  }
  const ok = check(res, {
    'otp verify 200': (r) => r.status === 200,
    'session cookie + dk_csrf': () => !!cookies.dk_csrf && Object.keys(cookies).length > 1,
  });
  return ok ? { cookies, csrf: cookies.dk_csrf } : null;
}

/** Request params for a signed-in browser: cookies on every call, CSRF header on writes. */
export function as(session, name, write = false, headers = {}) {
  return {
    cookies: session.cookies,
    headers: write ? { ...json, 'X-CSRF-Token': session.csrf, ...headers } : headers,
    tags: { name },
  };
}

/** Unique enough per request for an Idempotency-Key (no remote jslib import, so `k6 inspect` is offline). */
export const idempotencyKey = () =>
  `k6-${__VU}-${__ITER}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** A customer phone for this VU (spreads OTP rate limits over several test numbers). */
export const customerPhone = () => ACCOUNTS.customers[(__VU || 0) % ACCOUNTS.customers.length];
