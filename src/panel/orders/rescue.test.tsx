import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '@/mocks/node';
import { useToast } from '@/ui/toast';
import { db } from '../mocks/db';
import { panelHandlers, resetPanelMockDb } from '../mocks/handlers';
import { usePanelNav } from '../nav/nav';
import { useLive } from '../realtime/live';
import { PanelShell } from '../shell/PanelShell';
import { setSoundEngine, type SoundEngine } from '../sound/engine';
import { useOrders } from '../state/orders';
import { useRestaurant } from '../state/restaurant';
import { signedIn } from '../test/session';
import { settlementRows } from '../reports/present';
import type { Settlement } from '../api/types';
import { rescueWarning } from './rescue';
import { BRAND } from '@/brand';

// KAN-277 (D-249): «درخواست پیک دکون» on an own-courier order: quote → warning → explicit confirm → request.
beforeEach(() => {
  server.use(...panelHandlers);
  resetPanelMockDb();
  localStorage.clear();
  useToast.setState({ toasts: [] });
  useRestaurant.setState({ profile: null, status: 'idle', switching: false });
  useOrders.getState().reset();
  usePanelNav.getState().resetTo('login');
  setSoundEngine({
    startAlert: vi.fn(),
    stopAlert: vi.fn(),
    mute: vi.fn(),
    unlock: vi.fn(async () => true),
    applyLevel: vi.fn(),
  } as unknown as SoundEngine);
});

async function open(id: string) {
  signedIn();
  render(<PanelShell />);
  await screen.findByRole('heading', { level: 1, name: 'کبابی سنتی زاگرس' });
  await waitFor(() => expect(useLive.getState().status).toBe('open'));
  await waitFor(() => expect(useOrders.getState().status).toBe('ready'));
  act(() => usePanelNav.getState().push('order', { id }));
  return screen.findByTestId('order-detail');
}
const toastText = () => useToast.getState().toasts[0]?.text;

describe('request a Dokoon courier', () => {
  it('shows the button only on an own-courier order that the server allows it for', async () => {
    const d = await open('o8');
    expect(within(d).getByRole('button', { name: `درخواست پیک ${BRAND.name}` })).toBeInTheDocument();
  });

  it('has no button when the server does not allow it (Dokoon courier order)', async () => {
    const d = await open('o2');
    expect(within(d).queryByRole('button', { name: `درخواست پیک ${BRAND.name}` })).toBeNull();
  });

  it('warns with the server difference, needs the explicit confirm, then shows the Dokoon courier', async () => {
    const user = userEvent.setup();
    const d = await open('o8');
    await user.click(within(d).getByRole('button', { name: `درخواست پیک ${BRAND.name}` }));
    const dlg = await screen.findByRole('alertdialog', { name: `پیک ${BRAND.name} درخواست شود؟` });
    // fee 30 000 paid by the customer, mock Dokoon fee 45 000 → the server's difference is 15 000.
    expect(dlg).toHaveTextContent(
      `مابه‌التفاوت هزینه‌ی پیک ${BRAND.name} (۱۵٬۰۰۰ تومان) از تسویه‌ی بعدی شما کم می‌شود`,
    );
    expect(db.orders.find((o) => o.id === 'o8')?.deliveryProvider).toBe('RESTAURANT');
    await user.click(within(dlg).getByRole('button', { name: /می‌پذیرم/ }));
    await waitFor(() => expect(toastText()).toBe(`پیک ${BRAND.name} برای این سفارش درخواست شد`));
    expect(db.orders.find((o) => o.id === 'o8')?.deliveryProvider).toBe('LOGHMECHI');
    expect(
      within(await screen.findByTestId('order-detail')).getByText(`پیک ${BRAND.name}`),
    ).toBeInTheDocument();
    expect(screen.getByText(/پیک شما در دسترس نبود/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: `درخواست پیک ${BRAND.name}` })).toBeNull();
    // the finance block carries the COURIER_RESCUE_DIFF row with the server's label and amount
    const fin = screen.getByTestId('order-finance');
    expect(within(fin).getByText(`مابه‌التفاوت پیک ${BRAND.name}`)).toBeInTheDocument();
    expect(within(fin).getByText('− ۱۵٬۰۰۰ تومان')).toBeInTheDocument();
  });

  it('cancelling the warning sends nothing', async () => {
    const user = userEvent.setup();
    const d = await open('o8');
    await user.click(within(d).getByRole('button', { name: `درخواست پیک ${BRAND.name}` }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'انصراف' }));
    expect(db.orders.find((o) => o.id === 'o8')?.deliveryProvider).toBe('RESTAURANT');
  });

  it('an expired quote is fetched again and the warning is shown anew', async () => {
    const user = userEvent.setup();
    let quotes = 0;
    let posts = 0;
    server.use(
      http.post('*/v1/r/orders/:id/loghmechi-courier', () => {
        posts += 1;
        return HttpResponse.json(
          { code: 'QUOTE_EXPIRED', message: 'قیمت منقضی شده است؛ دوباره قیمت بگیرید' },
          { status: 409 },
        );
      }),
      http.post('*/v1/r/orders/:id/loghmechi-courier/quote', () => {
        quotes += 1;
        return HttpResponse.json({
          quoteId: `q${quotes}`,
          customerPaidFee: 30000,
          loghmechiFee: 40000 + quotes * 5000,
          difference: 10000 + quotes * 5000,
          termsVersion: 'v1',
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
        });
      }),
    );
    const d = await open('o8');
    await user.click(within(d).getByRole('button', { name: `درخواست پیک ${BRAND.name}` }));
    const first = await screen.findByRole('alertdialog');
    expect(first).toHaveTextContent('۱۵٬۰۰۰ تومان');
    await user.click(within(first).getByRole('button', { name: /می‌پذیرم/ }));
    await waitFor(() => expect(screen.getByRole('alertdialog')).toHaveTextContent('۲۰٬۰۰۰ تومان'));
    expect(quotes).toBe(2);
    expect(posts).toBe(1);
  });

  it('a difference of 0 says nothing is charged instead of showing «۰ تومان»', () => {
    expect(rescueWarning({ difference: 0 })).toMatch(/چیزی از شما کم نمی‌شود/);
    expect(rescueWarning({ difference: 0 })).not.toMatch(/۰ تومان/);
  });
});

describe('settlement', () => {
  it('lists each rescue difference and fault cost with the server label', () => {
    const s = {
      id: 's1',
      status: 'open',
      net: -100,
      adjustmentItems: [
        {
          kind: 'COURIER_RESCUE_DIFF',
          label: `مابه‌التفاوت پیک ${BRAND.name}`,
          amount: -15000,
          at: '2026-12-22T10:00:00Z',
        },
        { kind: 'FAULT_CANCEL_FEE', label: 'هزینه‌ی لغو', amount: -3000, at: '2026-12-22T10:00:00Z' },
        { kind: 'REFUND_ADJUSTMENT', label: 'اصلاح', amount: -1, at: '2026-12-22T10:00:00Z' },
      ],
    } as unknown as Settlement;
    const rows = settlementRows(s);
    expect(rows.find((r) => r.label === `مابه‌التفاوت پیک ${BRAND.name}`)?.value).toBe('− ۱۵٬۰۰۰ تومان');
    expect(rows.find((r) => r.label === 'هزینه‌ی لغو')?.value).toBe('− ۳٬۰۰۰ تومان');
    expect(rows.find((r) => r.label === 'اصلاح')).toBeUndefined();
  });
});
