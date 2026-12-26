import { BRAND } from '@/brand';
import { buildXlsx, XLSX_MIME, type XlsxCell } from '@/lib/xlsx';
import { normalizeDigits } from '@/lib/format';
import { tehranIsoDay } from '@/lib/jalali';
import { saveFile } from '@/lib/saveFile';
import type { components } from '../api/schema';
import { cityQuery, useAdminCity } from '../auth/access';
import { adminApi, useAdminSession } from '../auth/session';

type ExportTable = components['schemas']['ExportTable'];

/**
 * «خروجی اکسل» of any admin list (KAN-215, ROADMAP-ADMIN §2 «Excel»): the server gives the masked rows of the
 * list's current filters and city, the export is written to the activity log, and only then the file is
 * built with `src/lib/xlsx.ts` and handed over. No log entry → no file.
 */
export interface ExportSpec {
  /** List key on the server, e.g. `audit`, `restaurants`. */
  list: string;
  /** The list's current filters (the same as the screen), without paging. */
  filters: Record<string, string>;
  q?: string;
}

export interface ExportDeps {
  save: (blob: Blob, name: string) => Promise<unknown>;
  now: () => number;
}
const defaults: ExportDeps = { save: (blob, name) => saveFile(blob, name), now: () => Date.now() };

export class ExportError extends Error {}

/**
 * A phone cell is shown masked (`0912***4567`) even if a server bug sent it whole: defence in depth for the
 * rule that full phone numbers never leave the server (CLAUDE.md, security checklist).
 */
export function maskPhoneCell(v: XlsxCell): XlsxCell {
  if (v === null || v === undefined) return v;
  const text = normalizeDigits(String(v)).trim();
  const compact = text.replace(/[\s()+-]/g, '');
  if (!/^\d{7,}$/.test(compact)) return text;
  return `${compact.slice(0, 4)}***${compact.slice(-4)}`;
}

/** Sheet rows of a server table: header first; phone columns masked. */
export function tableRows(table: ExportTable): XlsxCell[][] {
  const phones = table.columns.map((c) => c.kind === 'phone');
  return [
    table.columns.map((c) => c.label),
    ...table.rows.map((r) => table.columns.map((_, i) => (phones[i] ? maskPhoneCell(r[i]) : r[i]))),
  ];
}

/** Builds and hands over the file; resolves the number of rows. Throws `ExportError` with a Persian text. */
export async function exportList(spec: ExportSpec, deps: ExportDeps = defaults): Promise<number> {
  const me = useAdminSession.getState().me;
  const cityId = useAdminCity.getState().cityId;
  const city = cityQuery(me, cityId);
  const api = adminApi();
  const { data } = await api.GET('/admin/exports/{list}', {
    params: {
      path: { list: spec.list },
      query: { ...city, ...(spec.q ? { q: spec.q } : {}), filters: spec.filters },
    },
  });
  if (!data) throw new ExportError('ساخت فایل انجام نشد؛ دوباره تلاش کنید.');
  const logged = await api.POST('/admin/audit/exports', {
    params: { header: { 'Idempotency-Key': crypto.randomUUID() } },
    body: { list: spec.list, cityId: city.cityId ?? null, filters: spec.filters, rows: data.rows.length },
  });
  if (logged.error || !logged.response.ok)
    throw new ExportError('ثبت خروجی در گزارش فعالیت انجام نشد؛ فایل ساخته نشد.');
  const bytes = buildXlsx([
    {
      name: data.title.slice(0, 28),
      rows: tableRows(data),
      widths: data.columns.map((c) => (c.kind === 'datetime' ? 20 : 22)),
    },
  ]);
  const blob = new Blob([bytes as BlobPart], { type: XLSX_MIME });
  await deps.save(blob, `${BRAND.slug}-admin-${spec.list}-${tehranIsoDay(deps.now())}.xlsx`);
  return data.rows.length;
}
