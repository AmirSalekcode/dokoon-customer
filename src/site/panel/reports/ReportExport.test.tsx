import { BRAND } from '@/brand';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { safeFileName } from '@/lib/saveFile';
import { server } from '@/mocks/node';
import { usePanelNav, useReports } from '@/panel/public';
import { panelHandlers, resetPanelMockDb } from '@/panel/publicMock';
import { readXlsx } from '@/test/xlsxRead';
import { useToast } from '@/ui/toast';
import { resetSiteSession } from '../../auth/session';
import { initRouter, setAccessCheck } from '../../router/router';
import PanelPage from '../PanelPage';
import { reportFileName } from './ReportExport';

// KAN-170 (S10.4): «خروجی اکسل» on the reports page — pick a period, the server's report becomes a file.
let stop: (() => void) | null = null;
let saved: { blob: Blob; name: string }[] = [];

beforeEach(() => {
  window.scrollTo = vi.fn();
  setAccessCheck(() => true);
  server.use(...panelHandlers);
  resetPanelMockDb();
  resetSiteSession();
  useReports.getState().reset();
  usePanelNav.getState().resetTo('orders');
  useToast.setState({ toasts: [] });
  saved = [];
  let last: Blob | null = null;
  Object.assign(URL, {
    createObjectURL: vi.fn((b: Blob) => ((last = b), 'blob:x')),
    revokeObjectURL: vi.fn(),
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    saved.push({ blob: last!, name: this.download });
  });
});
afterEach(() => {
  stop?.();
  stop = null;
  vi.restoreAllMocks();
});

function open(url = '/panel/reports') {
  window.history.replaceState(null, '', url);
  stop = initRouter();
  render(<PanelPage />);
}

describe('file name', () => {
  it('is ASCII with the period and the Jalali date', () => {
    expect(reportFileName('week', new Date('2026-12-05T08:00:00Z'))).toBe(
      `${BRAND.slug}-report-week-1405-09-14.xlsx`,
    );
    expect(reportFileName('today', new Date('2026-03-20T22:00:00Z'))).toBe(
      `${BRAND.slug}-report-today-1405-01-01.xlsx`,
    );
  });

  it('path parts never survive the save', () => {
    expect(safeFileName('../../etc/dokoon.xlsx')).not.toMatch(/[/\\]/);
    expect(safeFileName('..\\x.xlsx')).not.toMatch(/[/\\]/);
  });
});

describe('export', () => {
  it('downloads the picked period as a real four-sheet workbook from the server numbers', async () => {
    open('/panel/reports');
    await screen.findByText('۴٬۸۵۰٬۰۰۰ تومان');
    const user = userEvent.setup();
    const period = screen.getByLabelText('دوره‌ی فایل اکسل');
    expect(period).toHaveValue('today');
    await user.selectOptions(period, 'week');
    await user.click(screen.getByRole('button', { name: 'دریافت اکسل گزارش' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].name).toMatch(
      new RegExp(String.raw`^${BRAND.slug}-report-week-\d{4}-\d{2}-\d{2}\.xlsx$`),
    );
    const sheets = readXlsx(new Uint8Array(await saved[0].blob.arrayBuffer()));
    expect(sheets.map((s) => s.name)).toEqual(['خلاصه', 'تفکیک', 'پرفروش‌ها', 'سفارش‌ها']);
    const revenue = sheets[0].rows.find((r) => r[0].value === 'درآمد (تومان)')!;
    expect(revenue[1]).toMatchObject({ type: 'n', value: 31_200_000 });
    expect(useToast.getState().toasts.at(-1)?.text).toBe('فایل اکسل گزارش دانلود شد');
  });

  it('follows the period shown on the page', async () => {
    open('/panel/reports?period=month');
    await screen.findByText('۱۲۸٬۴۰۰٬۰۰۰ تومان');
    expect(screen.getByLabelText('دوره‌ی فایل اکسل')).toHaveValue('month');
  });

  it('a server error says so and offers a retry', async () => {
    open('/panel/reports');
    await screen.findByText('۴٬۸۵۰٬۰۰۰ تومان');
    server.use(
      http.get('*/v1/r/reports', () => HttpResponse.json({ code: 'E', message: 'x' }, { status: 500 })),
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'دریافت اکسل گزارش' }));
    expect(await screen.findByRole('button', { name: 'تلاش دوباره برای اکسل' })).toBeInTheDocument();
    expect(useToast.getState().toasts.at(-1)).toMatchObject({
      text: 'فایل اکسل ساخته نشد؛ دوباره تلاش کنید',
      tone: 'error',
    });
    expect(saved).toHaveLength(0);

    server.use(...panelHandlers);
    await user.click(screen.getByRole('button', { name: 'تلاش دوباره برای اکسل' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(screen.queryByRole('button', { name: 'تلاش دوباره برای اکسل' })).toBeNull();
  });

  it('is not on other panel pages', async () => {
    open('/panel/menu');
    await waitFor(() => expect(document.querySelector('[data-screen="menu"]')).not.toBeNull());
    expect(screen.queryByRole('button', { name: 'دریافت اکسل گزارش' })).toBeNull();
  });
});
