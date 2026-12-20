// k6 load: Excel export rows (KAN-238) — the heaviest read; the panel builds the file itself, so this only loads
// the server side (`GET /admin/exports/{list}`). Fewer VUs by default: exports are rare in real life.
import { sleep } from 'k6';
import { adminOptions, ensureSession, get } from './lib/admin.js';

export const options = adminOptions();
const LISTS = ['orders', 'customers', 'audit'];
export default function () {
  ensureSession();
  const list = LISTS[Math.floor(Math.random() * LISTS.length)];
  get(`/admin/exports/${list}`, '/admin/exports/{list}', {
    'export has rows': (r) => Array.isArray(r.json('rows')),
  });
  sleep(5);
}
