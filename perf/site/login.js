// k6 load: customer OTP login with the web cookie session, then /me (KAN-176).
// Staging must accept K6_OTP_CODE for the K6_CUSTOMER_PHONE numbers and not rate-limit them (release gate).
//   k6 run -e K6_BASE_URL=… -e K6_CUSTOMER_PHONE=… -e K6_OTP_CODE=… perf/site/login.js
import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE_URL, as, customerPhone, login, siteOptions } from './lib/site.js';

export const options = siteOptions();

export default function () {
  const session = login('', customerPhone());
  if (session) {
    const me = http.get(`${BASE_URL}/me`, as(session, '/me'));
    check(me, { 'me 200': (r) => r.status === 200 });
  }
  sleep(1);
}
