// k6 load: the big paged lists — all orders, customers, activity log (KAN-238).
import { sleep } from 'k6';
import { adminOptions, ensureSession, get } from './lib/admin.js';

export const options = adminOptions();
const LISTS = ['/admin/orders', '/admin/customers', '/admin/audit'];
export default function () {
  ensureSession();
  const path = LISTS[Math.floor(Math.random() * LISTS.length)];
  const page = 1 + Math.floor(Math.random() * 50);
  get(`${path}?page=${page}&pageSize=50`, path, { 'list has items': (r) => Array.isArray(r.json('items')) });
  sleep(1);
}
