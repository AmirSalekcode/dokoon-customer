import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCart } from '@/cart/cart';
import { bindSession, useSiteSession } from '../../auth/session';
import { useSiteAddresses } from '../../addresses/useSiteAddresses';
import { initRouter, useRouter } from '../../router/router';
import CartPage from './CartPage';

// KAN-151 (S6.1): /cart on the site — empty state, lines, remove at zero after a confirmation,
// Persian amounts, guest → login with `after=/checkout`. A guest is quoted too, without an address.
const api = vi.hoisted(() => ({ calls: 0, quote: null as unknown }));
vi.mock('../../auth/session', async (orig) => {
  const real = await orig<typeof import('../../auth/session')>();
  return {
    ...real,
    loadSession: async () => undefined,
    siteApi: () => ({
      // KAN-186: the restaurant row reads the restaurant's picture; its minimum order is never shown (D-151).
      GET: async () => ({
        data: { id: 'r1', name: 'کبابی نمونه', coverUrl: 'art:dk-kebab', minOrder: 150000 },
      }),
      POST: async () => {
        api.calls++;
        return { data: api.quote };
      },
    }),
  };
});

const add = (foodId: string, unitPrice: number) =>
  useCart
    .getState()
    .add({ id: 'r1', name: 'کبابی نمونه' }, { foodId, title: `غذا ${foodId}`, unitPrice, options: [] });

let stop: () => void;
beforeEach(() => {
  api.calls = 0;
  api.quote = null;
  useCart.getState().clear();
  useSiteSession.setState({ customer: 'out', user: null, error: null });
  useSiteAddresses.setState({ list: [], loaded: true, selectedId: null });
  window.history.replaceState(null, '', '/cart');
  stop = initRouter();
});
afterEach(() => {
  stop();
  cleanup();
});

describe('CartPage', () => {
  it('shows the empty state with a link to the restaurants', () => {
    render(<CartPage />);
    expect(screen.getByText('سبد خرید شما خالی است')).toBeTruthy();
    expect(screen.getByText('از رستوران‌ها غذای دلخواه خود را انتخاب کنید.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'دیدن رستوران‌ها' }));
    expect(useRouter.getState().url).toBe('/restaurants');
  });

  it('lists the lines with Persian amounts in toman', () => {
    add('f1', 120000);
    add('f1', 120000);
    render(<CartPage />);
    const list = screen.getByRole('list', { name: 'غذاهای سبد' });
    expect(within(list).getByText('غذا f1')).toBeTruthy();
    expect(screen.getByRole('button', { name: /ادامه/ }).textContent).toContain('۲۴۰٬۰۰۰ تومان');
  });

  it('asks before removing a line at zero', () => {
    add('f1', 120000);
    render(<CartPage />);
    fireEvent.click(screen.getByRole('button', { name: /کم کردن/ }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog.textContent).toContain('غذا f1');
    fireEvent.click(within(dialog).getByRole('button', { name: 'انصراف' }));
    expect(useCart.getState().lines).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /کم کردن/ }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'حذف' }));
    expect(useCart.getState().lines).toHaveLength(0);
  });

  it('sends a guest to the login, then to checkout', () => {
    add('f1', 120000);
    render(<CartPage />);
    fireEvent.click(screen.getByRole('button', { name: /ادامه/ }));
    expect(useRouter.getState().url).toBe('/login?after=%2Fcheckout');
  });

  it('quotes a guest: the unknown delivery fee is not free and a promo code asks for a sign-in', async () => {
    add('f1', 120000);
    useCart.getState().setPromo('WELCOME');
    api.quote = {
      lines: [{ foodId: 'f1', unitPrice: 120000, available: true }],
      itemsTotal: 120000,
      total: 120000,
      promo: { status: 'err', message: 'PROMO_SIGN_IN_REQUIRED' },
    };
    render(<CartPage />);
    expect(await screen.findByText('بعد از انتخاب آدرس')).toBeTruthy();
    expect(screen.getByText('برای استفاده از کد تخفیف وارد شوید')).toBeTruthy();
    expect(screen.getByRole('button', { name: /ادامه/ }).hasAttribute('disabled')).toBe(false);
  });

  it('does not quote before it knows whether the customer is signed in', () => {
    useSiteSession.setState({ customer: 'unknown' });
    add('f1', 120000);
    render(<CartPage />);
    expect(api.calls).toBe(0);
  });

  it('quotes a signed-in customer; an unavailable food blocks, a minimum order does not', async () => {
    useSiteSession.setState({ customer: 'in' });
    useSiteAddresses.setState({ list: [{ id: 'a1', title: 'خانه' } as never], selectedId: 'a1' });
    add('f1', 120000);
    api.quote = {
      lines: [{ foodId: 'f1', unitPrice: 120000, available: false }],
      itemsTotal: 120000,
      total: 150000,
      minOrder: 900000,
      belowMinBy: 750000,
    };
    render(<CartPage />);
    expect(await screen.findByText(/ناموجود را از سبد حذف کنید/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /ادامه/ }).hasAttribute('disabled')).toBe(true);
    expect(screen.queryByText(/حداقل/)).toBeNull();
    expect(api.calls).toBeGreaterThan(0);
  });

  it('a signed-in customer without an address goes on to choose one instead of being stuck', async () => {
    useSiteSession.setState({ customer: 'in' });
    add('f1', 120000);
    render(<CartPage />);
    expect(await screen.findByText(/بعد از انتخاب آدرس محاسبه می‌شود/)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(api.calls).toBe(0);
    const off = bindSession();
    fireEvent.click(screen.getByRole('button', { name: /ادامه/ }));
    expect(useRouter.getState().url).toBe('/checkout');
    off();
  });

  it('shows the design sections: restaurant row, note, promo and costs', async () => {
    add('f1', 120000);
    render(<CartPage />);
    expect(await screen.findByRole('heading', { name: 'کبابی نمونه' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'افزودن غذا' })).toBeTruthy();
    for (const h of ['یادداشت برای رستوران', 'کد تخفیف', 'خلاصه‌ی هزینه'])
      expect(screen.getByRole('heading', { name: h })).toBeTruthy();
    expect(screen.getByPlaceholderText('مثلاً: بدون پیاز، لطفاً کیسه‌ی جدا')).toBeTruthy();
    expect(screen.queryByText(/حداقل/)).toBeNull();
  });
});
