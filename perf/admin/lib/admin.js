// Shared setup for the admin panel's k6 load scenarios (KAN-238).
//
// The real run targets the backend's STAGING only (owner release gate): every address and account comes from
// env, never from this repo. NEVER point it at production.
//   K6_ADMIN_BASE_URL    admin API base, …/v1 (required for a real run)
//   K6_ADMIN_IDENTIFIER  test super admin (mobile or email)
//   K6_ADMIN_PASSWORD    its password
//   K6_ADMIN_OTP_CODE    the fixed SMS code staging accepts for that account
// Without K6_ADMIN_BASE_URL the scripts talk to the stand-in perf/backend/mock-server.mjs on loopback. That run
// (CI: `k6 run --vus 1 --iterations 1`) only proves the script works; it is never a load result.
//
// Session = the cookie session: verify sets HttpOnly dk_admin_session and a readable lc_csrf (all calls here are
// GETs, so no CSRF header is needed).
import http from 'k6/http';
import { check, fail } from 'k6';

export const MOCK = !__ENV.K6_ADMIN_BASE_URL;
export const BASE_URL = (__ENV.K6_ADMIN_BASE_URL || 'http://127.0.0.1:4020/v1').replace(/\/$/, '');
const HOST = BASE_URL.replace(/^https?:\/\//, '')
  .split('/')[0]
  .split(':')[0];
if (!MOCK && /^(www\.)?(admin\.)?loghmechiapp\.ir$/.test(HOST)) {
  fail('refusing to load-test a production host; use staging');
}

const ACCOUNT = MOCK
  ? { identifier: 'k6@example.test', password: 'k6-mock-password', code: '123456' }
  : {
      identifier: __ENV.K6_ADMIN_IDENTIFIER || '',
      password: __ENV.K6_ADMIN_PASSWORD || '',
      code: __ENV.K6_ADMIN_OTP_CODE || '',
    };
const JSON_HEADERS = { 'Content-Type': 'application/json' };

/** Ramp 0 → 50 → 200 → 0 VUs; p95 < 500 ms, < 1% failed requests. */
export function adminOptions(extra = {}) {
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

/** One sign-in (password → SMS code); returns the session cookies. */
export function signIn() {
  if (!ACCOUNT.identifier || !ACCOUNT.password || !ACCOUNT.code)
    fail('no test account: set K6_ADMIN_IDENTIFIER, K6_ADMIN_PASSWORD and K6_ADMIN_OTP_CODE');
  const step1 = http.post(
    `${BASE_URL}/admin/auth/login`,
    JSON.stringify({ identifier: ACCOUNT.identifier, password: ACCOUNT.password }),
    { headers: JSON_HEADERS, tags: { name: '/admin/auth/login' } },
  );
  const challengeId = step1.status === 200 ? step1.json('challengeId') : '';
  const step2 = http.post(
    `${BASE_URL}/admin/auth/otp/verify`,
    JSON.stringify({ challengeId, code: ACCOUNT.code }),
    { headers: JSON_HEADERS, tags: { name: '/admin/auth/otp/verify' } },
  );
  const ok = check(step2, {
    'admin sign-in 200': (r) => r.status === 200,
    'session cookie': (r) => !!r.cookies.dk_admin_session,
  });
  if (!ok) fail('admin sign-in failed');
  const cookies = {};
  for (const [name, values] of Object.entries(step2.cookies || {})) {
    if (values && values.length) cookies[name] = values[0].value;
  }
  return cookies;
}

let saved = null; // per VU: k6 empties the cookie jar every iteration, so the session is put back each time
/** Signs in once per VU and keeps that one session for every later iteration of the VU. */
export function ensureSession() {
  if (!saved) saved = signIn();
  const jar = http.cookieJar();
  for (const [name, value] of Object.entries(saved)) jar.set(BASE_URL, name, value, { path: '/' });
}

/** GET an admin path with a stable metric name; checks 200 and a JSON body. */
export function get(path, name, extraChecks = {}) {
  const res = http.get(`${BASE_URL}${path}`, { tags: { name } });
  check(res, { [`${name} 200`]: (r) => r.status === 200, ...extraChecks });
  return res;
}
