import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '@/mocks/node';
import { usePanelNav, useReports } from '@/panel/public';
import { panelHandlers, resetPanelMockDb } from '@/panel/publicMock';
import { resetSiteSession } from '../auth/session';
import { initRouter, setAccessCheck } from '../router/router';
import PanelPage from './PanelPage';
import { periodFromQuery, reportsUrl, samePanelUrl } from './reportsUrl';

// KAN-167 (S10.1): the owner's sales report on the site — period in the URL, server numbers only,
// the chart has an equivalent table for screen readers.
const here = () => window.location.pathname + window.location.search;
let stop: (() => void) | null = null;

function open(url: string) {
  window.history.replaceState(null, '', url);
  stop = initRouter();
  return render(<PanelPage />);
}

beforeEach(() => {
  window.scrollTo = vi.fn();
  setAccessCheck(() => true);
  server.use(...panelHandlers);
  resetPanelMockDb();
  resetSiteSession();
  useReports.getState().reset();
  usePanelNav.getState().resetTo('orders');
});
afterEach(() => {
  stop?.();
  stop = null;
});

describe('report period in the URL (pure)', () => {
  it('reads a known period, anything else is today', () => {
    expect(periodFromQuery({ period: 'week' })).toBe('week');
    expect(periodFromQuery({ period: 'month' })).toBe('month');
    expect(periodFromQuery({ period: 'year' })).toBe('today');
    expect(periodFromQuery({})).toBe('today');
  });

  it('writes today as the bare URL', () => {
    expect(reportsUrl('today')).toBe('/panel/reports');
    expect(reportsUrl('week')).toBe('/panel/reports?period=week');
  });

  it('a period change is the same panel screen; another screen is not', () => {
    expect(samePanelUrl('/panel/reports', '/panel/reports?period=month')).toBe(true);
    expect(samePanelUrl('/panel/reports', '/panel/reports')).toBe(true);
    expect(samePanelUrl('/panel/reports', '/panel/settlements')).toBe(false);
    expect(samePanelUrl('/panel/menu/new?cat=c1', '/panel/menu/new?cat=c2')).toBe(false);
  });
});

describe('reports page', () => {
  it.each([
    ['today', '/panel/reports', '۴٬۸۵۰٬۰۰۰ تومان', 'سفارش‌ها در ساعت‌های امروز'],
    ['week', '/panel/reports?period=week', '۳۱٬۲۰۰٬۰۰۰ تومان', 'سفارش‌ها در روزهای این هفته'],
    ['month', '/panel/reports?period=month', '۱۲۸٬۴۰۰٬۰۰۰ تومان', 'سفارش‌ها در هفته‌های این ماه'],
  ])('%s: opens from its URL with the server numbers and a chart table', async (_p, url, revenue, chart) => {
    open(url);
    expect(await screen.findByText(revenue)).toBeInTheDocument();
    expect(screen.getByRole('table', { name: chart })).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: new RegExp(chart) })).toBeNull();
  });

  it('switching the period moves the URL (replace) and keeps the same screen', async () => {
    open('/panel/reports');
    await screen.findByText('۴٬۸۵۰٬۰۰۰ تومان');
    const section = document.querySelector('[data-screen="reports"]');
    const length = window.history.length;
    const user = userEvent.setup();
    await user.click(screen.getByRole('tab', { name: 'این ماه' }));
    expect(await screen.findByText('۱۲۸٬۴۰۰٬۰۰۰ تومان')).toBeInTheDocument();
    expect(here()).toBe('/panel/reports?period=month');
    expect(window.history.length).toBe(length);
    expect(document.querySelector('[data-screen="reports"]')).toBe(section);
    await user.click(screen.getByRole('tab', { name: 'امروز' }));
    await waitFor(() => expect(here()).toBe('/panel/reports'));
  });

  it('an unknown period shows today', async () => {
    open('/panel/reports?period=year');
    expect(await screen.findByText('۴٬۸۵۰٬۰۰۰ تومان')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'امروز' })).toHaveAttribute('aria-selected', 'true');
  });

  it('only today, this week and this month: a custom range waits for the contract', async () => {
    open('/panel/reports');
    await screen.findByText('۴٬۸۵۰٬۰۰۰ تومان');
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['امروز', 'این هفته', 'این ماه']);
  });

  it('an empty period says so', async () => {
    server.use(
      http.get('*/v1/r/reports', () =>
        HttpResponse.json({
          period: 'week',
          revenue: 0,
          orders: 0,
          avgOrder: 0,
          avgPrepMinutes: 0,
          chart: [],
          topFoods: [],
        }),
      ),
    );
    open('/panel/reports?period=week');
    expect(await screen.findByText('در این بازه هنوز فروشی ثبت نشده است.')).toBeInTheDocument();
    expect(screen.getByText(/در این بازه سفارشی نبود/)).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
    await act(async () => {});
  });
});
