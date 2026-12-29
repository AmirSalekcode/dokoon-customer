import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '@/mocks/node';
import { useToast } from '@/ui/toast';
import { db } from '../mocks/db';
import { panelHandlers, resetPanelMockDb } from '../mocks/handlers';
import { usePanelNav } from '../nav/nav';
import { useLive } from '../realtime/live';
import { PanelShell } from '../shell/PanelShell';
import { setSoundEngine, type SoundEngine } from '../sound/engine';
import { useHistory } from '../state/history';
import { useOrders } from '../state/orders';
import { useOrdersUi } from '../state/ordersUi';
import { useRestaurant } from '../state/restaurant';
import { signedIn, signedOut } from '../test/session';
import { PRINT_KEY, usePrint } from './print';
import { resetRejectReasons } from './reasons';
import { BRAND } from '@/brand';

// KAN-65: order detail — steps new → prep → ready → way, +5 min, cancel, 409, masked customer, receipt.
beforeEach(() => {
  server.use(...panelHandlers);
  resetPanelMockDb();
  loghmechiOnly();
  resetRejectReasons();
  localStorage.clear();
  useToast.setState({ toasts: [] });
  useRestaurant.setState({ profile: null, status: 'idle', switching: false });
  useOrders.getState().reset();
  useOrdersUi.getState().reset();
  useHistory.getState().reset();
  usePrint.setState({ order: null, paper: '80mm' });
  usePanelNav.getState().resetTo('login');
  setSoundEngine({
    startAlert: vi.fn(),
    stopAlert: vi.fn(),
    mute: vi.fn(),
    unlock: vi.fn(async () => true),
    applyLevel: vi.fn(),
  } as unknown as SoundEngine);
});
afterEach(() => {
  signedOut();
  setSoundEngine(null);
  vi.restoreAllMocks();
});

/** The Dokoon-courier flow of KAN-65; the per-method orders have their own tests below. */
const loghmechiOnly = () => {
  db.orders = db.orders.filter((o) => !['o8', 'o9', 'o10', 'o11'].includes(o.id!));
};

async function boot() {
  signedIn();
  render(<PanelShell />);
  await screen.findByRole('heading', { level: 1, name: 'کبابی سنتی زاگرس' });
  await waitFor(() => expect(useLive.getState().status).toBe('open'));
  await waitFor(() => expect(useOrders.getState().status).toBe('ready'));
}
const top = () => usePanelNav.getState().stack.at(-1)!;
const detail = () => screen.getByTestId('order-detail');
const toastText = () => useToast.getState().toasts[0]?.text;

async function openFirst(user: ReturnType<typeof userEvent.setup>, tabName: string) {
  await user.click(screen.getByRole('tab', { name: tabName }));
  await user.click(screen.getAllByRole('button', { name: /^جزئیات سفارش/ })[0]);
  await waitFor(() => expect(top().screen).toBe('order'));
  return detail();
}

describe('order detail', () => {
  it('phone: the card opens the order screen; masked customer, no call buttons; back returns exactly', async () => {
    const user = userEvent.setup();
    await boot();
    const d = await openFirst(user, 'جدید ۲');
    expect(screen.getByRole('heading', { level: 1, name: 'جزئیات سفارش' })).toBeInTheDocument();
    expect(within(d).getByText(/•••/)).toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: /تماس/ })).toBeNull();
    expect(within(d).getByRole('button', { name: 'پذیرش سفارش' })).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: 'رد سفارش' })).toBeInTheDocument();
    act(() => void usePanelNav.getState().handleSystemBack());
    expect(top().screen).toBe('orders');
    expect(screen.getByRole('tab', { name: 'جدید ۲' })).toHaveAttribute('aria-selected', 'true');
  });

  it('full cycle from the detail: new → prep (+5) → ready → way', async () => {
    const user = userEvent.setup();
    await boot();
    const d = await openFirst(user, 'جدید ۲');
    const id = top().params.id;

    await user.click(within(d).getByRole('button', { name: 'پذیرش سفارش' }));
    const sheet = screen.getByRole('dialog', { name: 'زمان آماده‌سازی' });
    await user.click(within(sheet).getByRole('button', { name: /^۲۰/ }));
    await user.click(within(sheet).getByRole('button', { name: 'تأیید و پذیرش سفارش' }));
    await waitFor(() => expect(within(d).getByText('زمان آماده‌سازی: ۲۰ دقیقه')).toBeInTheDocument());

    await user.click(within(d).getByRole('button', { name: 'افزودن ۵ دقیقه به زمان آماده‌سازی' }));
    await waitFor(() => expect(within(d).getByText('زمان آماده‌سازی: ۲۵ دقیقه')).toBeInTheDocument());
    expect(toastText()).toBe('۵ دقیقه به زمان آماده‌سازی اضافه شد');

    await user.click(within(d).getByRole('button', { name: 'سفارش آماده است' }));
    await waitFor(() => expect(within(d).getByText('آماده تحویل به پیک')).toBeInTheDocument());
    expect(within(d).getByText('حسین جعفری')).toBeInTheDocument();

    await user.click(within(d).getByRole('button', { name: 'تحویل به پیک شد' }));
    await waitFor(() =>
      expect(within(d).getByText('در مسیر مشتری', { selector: 'span' })).toBeInTheDocument(),
    );
    expect(within(d).queryByRole('button', { name: 'تحویل به پیک شد' })).toBeNull();
    expect(within(d).queryByRole('button', { name: 'رد سفارش' })).toBeNull();
    expect(useOrders.getState().byId[id].status).toBe('way');
  });

  it('409 on an invalid step: the server message and the detail shows the real state', async () => {
    const user = userEvent.setup();
    await boot();
    const d = await openFirst(user, 'آماده / در مسیر ۲');
    // Already handed over on another device.
    db.orders.find((o) => o.id === top().params.id)!.status = 'way';
    await user.click(within(d).getByRole('button', { name: 'تحویل به پیک شد' }));
    await waitFor(() => expect(toastText()).toBe('وضعیت این سفارش تغییر کرده است؛ صفحه را تازه کنید'));
    await waitFor(() =>
      expect(within(d).getByText('در مسیر مشتری', { selector: 'span' })).toBeInTheDocument(),
    );
  });

  it('cancel while preparing: «لغو» reasons, the detail keeps showing the cancelled order', async () => {
    const user = userEvent.setup();
    await boot();
    const d = await openFirst(user, 'در حال آماده‌سازی ۱');
    await user.click(within(d).getByRole('button', { name: 'لغو سفارش' }));
    const reasons = await screen.findByRole('radiogroup', { name: 'دلیل لغو سفارش' });
    await user.click(within(reasons).getByRole('radio', { name: 'مواد اولیه تمام شده' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'لغو سفارش' }));
    await waitFor(() => expect(within(detail()).getByText('لغو شد')).toBeInTheDocument());
    expect(within(detail()).getByText('دلیل: مواد اولیه تمام شده')).toBeInTheDocument();
    expect(toastText()).toBe('سفارش لغو شد');
    expect(Object.values(useOrders.getState().byId).some((o) => o.status === 'prep')).toBe(false);
  });

  it('an order not in memory (history after reload) is fetched by id', async () => {
    await boot();
    act(() => usePanelNav.getState().push('order', { id: 'h3' }));
    expect(await screen.findByText('تحویل شد')).toBeInTheDocument();
    act(() => usePanelNav.getState().push('order', { id: 'nope' }));
    expect(await screen.findByText('سفارش پیدا نشد')).toBeInTheDocument();
  });

  it('receipt: prints the order after it rendered; paper size is kept per device', async () => {
    const user = userEvent.setup();
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    await boot();
    const d = await openFirst(user, 'جدید ۲');
    await user.click(within(d).getByRole('button', { name: 'آ۴' }));
    expect(localStorage.getItem(PRINT_KEY)).toBe('a4');
    await user.click(within(d).getByRole('button', { name: 'چاپ رسید' }));
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    const receipt = screen.getByTestId('receipt');
    expect(receipt.className).toMatch(/a4/);
    expect(within(receipt).getByText('کبابی سنتی زاگرس')).toBeInTheDocument();
    expect(within(receipt).getByText(`سفارش ${within(d).getByText(/^#/).textContent}`)).toBeInTheDocument();
  });
});

// KAN-262: the three delivery methods — label, buttons from allowedActions, phone reveal, print slip.
describe('delivery methods in the order detail', () => {
  const open = async (id: string) => {
    resetPanelMockDb();
    await boot();
    act(() => usePanelNav.getState().push('order', { id }));
    await waitFor(() => expect(top().screen).toBe('order'));
    return detail();
  };
  const phoneLink = (d: HTMLElement) => within(d).queryByRole('link', { name: /تماس با مشتری/ });

  // KAN-266: the finance block shows the server numbers; a negative due is a debt.
  it('finance block: gross, commission, courier fee, cash received and the debt, as sent', async () => {
    resetPanelMockDb();
    await boot();
    act(() => usePanelNav.getState().push('order', { id: 'f7' }));
    const fin = await screen.findByTestId('order-finance');
    expect(within(fin).getByText('۵۵۰٬۰۰۰ تومان')).toBeInTheDocument();
    expect(within(fin).getByText(`کمیسیون ${BRAND.name} (۱۲٪)`)).toBeInTheDocument();
    expect(within(fin).getByText('− ۶۶٬۰۰۰ تومان')).toBeInTheDocument();
    expect(within(fin).getByText(`بدهی شما به ${BRAND.name}`).nextSibling).toHaveTextContent('۶۶٬۰۰۰ تومان');
  });

  it('own courier: label, full phone + call and address, ready → handover → «تحویل داده شد», masked again after', async () => {
    const user = userEvent.setup();
    const d = await open('o8');
    expect(within(d).getByText('پیک رستوران')).toBeInTheDocument();
    expect(within(d).getByText('۰۹۱۳۱۲۳۴۴۱۰')).toBeInTheDocument();
    expect(phoneLink(d)).toHaveAttribute('href', 'tel:09131234410');
    expect(within(d).getByText(/کوچه‌ی/)).toBeInTheDocument();
    // KAN-271: routing in the restaurant's own map app (Neshan / Balad), never the other methods.
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    await user.click(within(d).getByRole('button', { name: 'مسیریابی با نشان' }));
    expect(openSpy).toHaveBeenCalledWith(
      expect.stringContaining('https://neshan.org/maps/'),
      '_blank',
      'noopener',
    );
    expect(within(d).getByRole('button', { name: 'مسیریابی با بلد' })).toBeInTheDocument();
    openSpy.mockRestore();
    expect(within(d).getByText('نقدی هنگام تحویل؛ پیک رستوران از مشتری می‌گیرد')).toBeInTheDocument();

    await user.click(within(d).getByRole('button', { name: 'سفارش آماده است' }));
    await waitFor(() =>
      expect(within(d).getByRole('button', { name: 'تحویل به پیک شد' })).toBeInTheDocument(),
    );
    await user.click(within(d).getByRole('button', { name: 'تحویل به پیک شد' }));
    await waitFor(() => expect(within(d).getByRole('button', { name: 'تحویل داده شد' })).toBeInTheDocument());
    expect(toastText()).toBe('تحویل به پیک ثبت شد');
    expect(phoneLink(d)).not.toBeNull();
    expect(within(d).queryByRole('button', { name: 'رد سفارش' })).toBeNull();

    await user.click(within(d).getByRole('button', { name: 'تحویل داده شد' }));
    await waitFor(() => expect(within(d).getByText('تحویل شد')).toBeInTheDocument());
    expect(toastText()).toBe('تحویل سفارش ثبت شد');
    expect(phoneLink(d)).toBeNull();
    expect(within(d).queryByText('۰۹۱۳۱۲۳۴۴۱۰')).toBeNull();
    expect(within(d).getByText(/•••/)).toBeInTheDocument();
    expect(within(d).queryByText(/کوچه‌ی/)).toBeNull();
    expect(within(d).queryByRole('button', { name: /مسیریابی/ })).toBeNull();
  });

  it('pickup: «آمادهٔ تحویل» then «تحویل مشتری شد»; no phone link, no address', async () => {
    const user = userEvent.setup();
    const d = await open('o10');
    expect(within(d).getByText('مراجعهٔ حضوری', { selector: 'span' })).toBeInTheDocument();
    expect(phoneLink(d)).toBeNull();
    await user.click(within(d).getByRole('button', { name: 'پذیرش سفارش' }));
    const sheet = screen.getByRole('dialog', { name: 'زمان آماده‌سازی' });
    await user.click(within(sheet).getByRole('button', { name: /^۱۵/ }));
    await user.click(within(sheet).getByRole('button', { name: 'تأیید و پذیرش سفارش' }));
    await waitFor(() => expect(within(d).getByRole('button', { name: 'آمادهٔ تحویل' })).toBeInTheDocument());
    // A pickup order has no courier step.
    expect(within(d).queryByRole('button', { name: /تحویل به پیک/ })).toBeNull();

    await user.click(within(d).getByRole('button', { name: 'آمادهٔ تحویل' }));
    await waitFor(() =>
      expect(within(d).getByRole('button', { name: 'تحویل مشتری شد' })).toBeInTheDocument(),
    );
    expect(toastText()).toBe('سفارش آماده شد؛ مشتری مطلع می‌شود');
    expect(within(d).queryByText('حسین جعفری')).toBeNull();

    await user.click(within(d).getByRole('button', { name: 'تحویل مشتری شد' }));
    await waitFor(() =>
      expect(within(d).getByText('تحویل مشتری شد', { selector: 'span' })).toBeInTheDocument(),
    );
    expect(useOrders.getState().byId.o10?.status ?? useOrders.getState().finished.o10?.status).toBe('done');
  });

  it('Dokoon courier order: label, masked phone, no call link', async () => {
    const d = await open('o3');
    expect(within(d).getByText(`پیک ${BRAND.name}`)).toBeInTheDocument();
    expect(phoneLink(d)).toBeNull();
    expect(within(d).getByText(/•••/)).toBeInTheDocument();
  });

  it('illegal transition: the server message is shown and the detail re-reads the real state', async () => {
    const user = userEvent.setup();
    const d = await open('o8');
    // Shipped on another device without a live event reaching this one.
    db.orders.find((o) => o.id === 'o8')!.status = 'way';
    await user.click(within(d).getByRole('button', { name: 'سفارش آماده است' }));
    await waitFor(() => expect(toastText()).toBe('وضعیت این سفارش تغییر کرده است؛ صفحه را تازه کنید'));
    await waitFor(() => expect(within(d).getByRole('button', { name: 'تحویل داده شد' })).toBeInTheDocument());
  });

  it('reject reasons hide «آدرس خارج از محدوده است» for pickup', async () => {
    const user = userEvent.setup();
    const d = await open('o10');
    await user.click(within(d).getByRole('button', { name: 'رد سفارش' }));
    const reasons = await screen.findByRole('radiogroup', { name: 'دلیل رد سفارش' });
    expect(within(reasons).getByRole('radio', { name: 'مواد اولیه تمام شده' })).toBeInTheDocument();
    expect(within(reasons).queryByRole('radio', { name: 'آدرس خارج از محدوده است' })).toBeNull();
  });

  it('print slip shows the method', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'print').mockImplementation(() => {});
    const d = await open('o11');
    await user.click(within(d).getByRole('button', { name: 'چاپ رسید' }));
    await waitFor(() => expect(screen.getByTestId('receipt')).toBeInTheDocument());
    expect(within(screen.getByTestId('receipt')).getByTestId('receipt-method')).toHaveTextContent(
      'مراجعهٔ حضوری',
    );
  });
});
