// k6 load: payments list with paging (KAN-238).
import { sleep } from 'k6';
import { adminOptions, ensureSession, get } from './lib/admin.js';

export const options = adminOptions();
export default function () {
  ensureSession();
  const page = 1 + Math.floor(Math.random() * 20);
  get(`/admin/payments?page=${page}&pageSize=50`, '/admin/payments', {
    'payments has items': (r) => Array.isArray(r.json('items')),
  });
  sleep(1);
}
