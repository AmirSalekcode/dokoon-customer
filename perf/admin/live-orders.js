// k6 load: live orders screen (KAN-238) — the 15 s polling fallback plus the stuck limits, many admins at once.
//   k6 run -e K6_ADMIN_BASE_URL=<STAGING admin API …/v1> perf/admin/live-orders.js
import { sleep } from 'k6';
import { adminOptions, ensureSession, get } from './lib/admin.js';

export const options = adminOptions();
export default function () {
  ensureSession();
  get('/admin/settings/order-limits', '/admin/settings/order-limits');
  get('/admin/orders/live', '/admin/orders/live', {
    'live has items': (r) => Array.isArray(r.json('items')),
  });
  sleep(15);
}
