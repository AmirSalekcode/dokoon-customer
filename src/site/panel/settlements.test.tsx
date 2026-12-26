import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '@/mocks/node';
import { usePanelNav, useReports } from '@/panel/public';
import { panelHandlers, resetPanelMockDb } from '@/panel/publicMock';
import { resetSiteSession } from '../auth/session';
import { initRouter, setAccessCheck } from '../router/router';
import PanelPage from './PanelPage';
import { BRAND } from '@/brand';

// KAN-168 (S10.2): settlements on the site — list, detail, commission read-only, cash numbers from the server
// (labelled «نمونه» in demo builds, D-157), masked Sheba.
const here = () => window.location.pathname + window.location.search;
let stop: (() => void) | null = null;

function open(url: string) {
  window.history.replaceState(null, '', url);
  stop = initRouter();
  return render(<PanelPage />);
}

beforeEach(() => {
  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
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

describe('settlements list', () => {
  it('lists every settlement with its amount, status and stored commission', async () => {
    open('/panel/settlements');
    const row = await screen.findByRole('button', { name: /هفته‌ی ۴ آبان/ });
    expect(row).toHaveTextContent('واریز شد');
    expect(row).toHaveTextContent('کمیسیون ۱۲٪');
    expect(row).toHaveTextContent('۲۶٬۷۸۸٬۰۰۰ تومان');
    expect(screen.getAllByRole('button', { name: /هفته/ }).length).toBeGreaterThanOrEqual(3);
    expect(screen.getByText(/اعداد تسویه در این نسخه نمونه‌اند/)).toBeInTheDocument();
  });

  it('the settlements URL brings the settlements section into view', async () => {
    open('/panel/settlements');
    await screen.findByRole('button', { name: /هفته‌ی ۴ آبان/ });
    await waitFor(() => expect(Element.prototype.scrollIntoView).toHaveBeenCalled());
  });

  it('empty', async () => {
    server.use(http.get('*/v1/r/settlements', () => HttpResponse.json([])));
    open('/panel/settlements');
    expect(await screen.findByText('هنوز تسویه‌ای نیست')).toBeInTheDocument();
  });

  it('error, then retry', async () => {
    server.use(
      http.get('*/v1/r/settlements', () => HttpResponse.json({ code: 'X', message: 'x' }, { status: 429 })),
    );
    open('/panel/settlements');
    expect(await screen.findByText('فهرست تسویه‌ها دریافت نشد.')).toBeInTheDocument();
    server.use(...panelHandlers);
    await userEvent.setup().click(screen.getByRole('button', { name: 'تلاش دوباره' }));
    expect(await screen.findByRole('button', { name: /هفته‌ی ۴ آبان/ })).toBeInTheDocument();
  });
});

describe('settlement detail', () => {
  it('opens from the list at its own URL; commission is read-only and the cash row is a labelled sample', async () => {
    open('/panel/settlements');
    await userEvent.setup().click(await screen.findByRole('button', { name: /هفته‌ی ۴ آبان/ }));
    expect(here()).toBe('/panel/settlements/s2');
    const list = (await screen.findByText(`طلب شما از ${BRAND.name}`)).closest('dl')!;
    expect(within(list).getByText(`کمیسیون ${BRAND.name} (۱۲٪)`)).toBeInTheDocument();
    expect(within(list).getByText('فروش نقدی · نمونه')).toBeInTheDocument();
    expect(within(list).getByText(/IR/)).toHaveTextContent('****');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('spinbutton')).toBeNull();
  });
});
