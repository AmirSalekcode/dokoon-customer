import { unwrapSupport, type SupportApi } from '@/lib/supportApi';
import { panelApi } from '../api/client';
import { uploadFile } from '../upload/upload';

/**
 * The restaurant's support client (KAN-269, D-212): `/r/support/*` + `GET /r/faq` for the shared support pages.
 * Phone (priority line), hours, reasons, FAQ and photo limits are server data (D-221). The old one-way
 * `POST /r/support/messages` is gone (removed in KAN-271). Photos: `POST /uploads` with purpose=ticket.
 */
export const panelSupportApi: SupportApi = {
  settings: async () =>
    unwrapSupport(await panelApi().GET('/r/support/settings'), 'تنظیمات پشتیبانی خوانده نشد.') as never,
  faq: async () => unwrapSupport(await panelApi().GET('/r/faq'), 'پرسش‌ها خوانده نشد.') as never,
  reasons: async () => unwrapSupport(await panelApi().GET('/r/support/reasons')) as never,
  tickets: async () =>
    (unwrapSupport(await panelApi().GET('/r/support/tickets')) as { items?: never[] }).items ?? [],
  ticket: async (id) =>
    unwrapSupport(await panelApi().GET('/r/support/tickets/{id}', { params: { path: { id } } })) as never,
  create: async (key, body) =>
    unwrapSupport(
      await panelApi().POST('/r/support/tickets', {
        params: { header: { 'Idempotency-Key': key } },
        body,
      }),
    ) as never,
  reply: async (id, key, body) =>
    unwrapSupport(
      await panelApi().POST('/r/support/tickets/{id}/messages', {
        params: { path: { id }, header: { 'Idempotency-Key': key } },
        body,
      }),
    ) as never,
  upload: async (file) => uploadFile(file, panelApi(), { purpose: 'ticket' }),
};
