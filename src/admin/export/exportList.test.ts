import { BRAND } from '@/brand';
import { http, HttpResponse } from 'msw';
import { installMockFetch } from '@/lib/mockFetch';
import { pickCity } from '../auth/access';
import { useAdminSession } from '../auth/session';
import { exportList, ExportError, maskPhoneCell, tableRows } from './exportList';

const p = (path: string) => `*/v1/admin${path}`;
const ME = { id: 'a1', name: 'امیر', email: 'a@b.c', role: 'super' as const, city: null };
const TABLE = {
  title: 'مشتری‌ها',
  truncated: false,
  columns: [
    { key: 'name', label: 'نام', kind: 'text' as const },
    { key: 'phone', label: 'موبایل', kind: 'phone' as const },
    { key: 'total', label: 'جمع', kind: 'money' as const },
  ],
  rows: [
    ['سارا', '0912***4567', 120000],
    // A server bug: a whole phone number. It must not reach the file.
    ['علی', '09121234567', 80000],
  ],
};

describe('maskPhoneCell', () => {
  it('masks a whole number, keeps a masked one', () => {
    expect(maskPhoneCell('09121234567')).toBe('0912***4567');
    expect(maskPhoneCell('۰۹۱۲ ۱۲۳ ۴۵۶۷')).toBe('0912***4567');
    expect(maskPhoneCell('+98 912-123-4567')).toBe('9891***4567');
    expect(maskPhoneCell('0912***4567')).toBe('0912***4567');
    expect(maskPhoneCell(null)).toBeNull();
  });

  it('only phone columns are touched', () => {
    expect(tableRows(TABLE)).toEqual([
      ['نام', 'موبایل', 'جمع'],
      ['سارا', '0912***4567', 120000],
      ['علی', '0912***4567', 80000],
    ]);
  });
});

describe('exportList', () => {
  let uninstall: () => void;
  let calls: { exports: URL[]; audits: unknown[] };
  let auditStatus: number;
  beforeEach(() => {
    calls = { exports: [], audits: [] };
    auditStatus = 204;
    useAdminSession.setState({ status: 'signedIn', me: ME });
    pickCity('shahreza');
    uninstall = installMockFetch([
      http.get(p('/exports/:list'), ({ request }) => {
        calls.exports.push(new URL(request.url));
        return HttpResponse.json(TABLE);
      }),
      http.post(p('/audit/exports'), async ({ request }) => {
        calls.audits.push(await request.json());
        return auditStatus === 204
          ? new HttpResponse(null, { status: 204 })
          : HttpResponse.json({ code: 'VALIDATION', message: 'x' }, { status: auditStatus });
      }),
    ]);
  });
  afterEach(() => {
    uninstall();
    pickCity(null);
  });

  it('asks for the current filters and city, logs the export once, then saves a masked file', async () => {
    const save = vi.fn(async () => {});
    const n = await exportList(
      { list: 'customers', filters: { status: 'active' }, q: 'سارا' },
      { save, now: () => Date.parse('2026-12-18T08:00:00Z') },
    );
    expect(n).toBe(2);
    const url = calls.exports[0];
    expect(url.pathname).toMatch(/\/admin\/exports\/customers$/);
    expect(url.searchParams.get('cityId')).toBe('shahreza');
    expect(url.searchParams.get('filters[status]')).toBe('active');
    expect(url.searchParams.get('q')).toBe('سارا');
    expect(calls.audits).toEqual([
      { list: 'customers', cityId: 'shahreza', filters: { status: 'active' }, rows: 2 },
    ]);
    expect(save).toHaveBeenCalledTimes(1);
    const [blob, name] = save.mock.calls[0] as unknown as [Blob, string];
    expect(name).toBe(`${BRAND.slug}-admin-customers-2026-12-18.xlsx`);
    const text = new TextDecoder().decode(new Uint8Array(await blob.arrayBuffer()));
    expect(text).toContain('0912***4567');
    expect(text).not.toContain('09121234567');
  });

  it('no log entry → no file', async () => {
    auditStatus = 400;
    const save = vi.fn(async () => {});
    await expect(
      exportList({ list: 'customers', filters: {} }, { save, now: Date.now }),
    ).rejects.toBeInstanceOf(ExportError);
    expect(calls.audits).toHaveLength(1);
    expect(save).not.toHaveBeenCalled();
  });

  it('a city admin sends no city', async () => {
    useAdminSession.setState({
      status: 'signedIn',
      me: { ...ME, role: 'city', city: { id: 'jam', name: 'جم', active: true } },
    });
    await exportList({ list: 'customers', filters: {} }, { save: async () => {}, now: Date.now });
    expect(calls.exports[0].searchParams.has('cityId')).toBe(false);
    expect(calls.audits[0]).toMatchObject({ cityId: null });
  });
});
