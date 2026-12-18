import { postUpload } from '@/lib/upload';
import { unwrapSupport, type SupportApi } from '@/lib/supportApi';
import { courierApi } from '../api/client';
import { COURIER_FAQ } from './content';

/**
 * The courier's support client (KAN-269, D-212): `/c/support/*` for the shared support pages. Phone, hours,
 * reasons and photo limits are server data (D-221). Photos: `POST /uploads` with purpose=ticket.
 */
export const courierSupportApi: SupportApi = {
  settings: async () =>
    unwrapSupport(await courierApi().GET('/c/support/settings'), 'تنظیمات پشتیبانی خوانده نشد.') as never,
  faq: async () => COURIER_FAQ,
  reasons: async () => unwrapSupport(await courierApi().GET('/c/support/reasons')) as never,
  tickets: async () =>
    (unwrapSupport(await courierApi().GET('/c/support/tickets', { params: { query: {} } })) as {
      items?: never[];
    }).items ?? [],
  ticket: async (id) =>
    unwrapSupport(
      await courierApi().GET('/c/support/tickets/{id}', { params: { path: { id } } }),
    ) as never,
  create: async (key, body) =>
    unwrapSupport(
      await courierApi().POST('/c/support/tickets', {
        params: { header: { 'Idempotency-Key': key } },
        body,
      }),
    ) as never,
  reply: async (id, key, body) =>
    unwrapSupport(
      await courierApi().POST('/c/support/tickets/{id}/messages', {
        params: { path: { id }, header: { 'Idempotency-Key': key } },
        body,
      }),
    ) as never,
  upload: async (file) => postUpload(courierApi(), file, { purpose: 'ticket' }),
};
