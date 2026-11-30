import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@/api/types';
import { useCart } from '@/cart/cart';
import { resetSiteSession, useSiteSession } from '../../auth/session';
import { initRouter, useRouter } from '../../router/router';
import { axeViolations } from '../../test/axe';
import { fakeMedia } from '../../test/fakeMedia';
import { SiteHeader } from './SiteHeader';

// KAN-138 (S3.1): site header — guest, signed-in customer, restaurant owner, phone menu.
const DESKTOP = { '(min-width: 1200px)': true };
const user = (name: string) => ({ id: 'u1', name, phone: '09120000000' }) as unknown as User;

let stop: () => void;
const open = (url = '/') => {
  window.history.replaceState(null, '', url);
  stop = initRouter();
};
const as = (patch: Partial<ReturnType<typeof useSiteSession.getState>>) =>
  useSiteSession.setState({ customer: 'out', owner: 'out', user: null, ...patch });

beforeEach(() => {
  resetSiteSession();
  useCart.getState().clear();
  as({});
});
afterEach(() => {
  cleanup();
  stop();
  vi.unstubAllGlobals();
});

describe('SiteHeader', () => {
  it('shows a guest the sign-in link without opening anything', () => {
    open();
    render(<SiteHeader />);
    expect(screen.getByRole('link', { name: 'ورود' })).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('link', { name: /پنل/ })).toBeNull();
  });

  it('returns to the current page after sign-in', () => {
    open('/offers');
    render(<SiteHeader />);
    expect(screen.getByRole('link', { name: 'ورود' })).toHaveAttribute('href', '/login?after=%2Foffers');
  });

  it('shows the navigation inline on wide screens', () => {
    fakeMedia(DESKTOP);
    open();
    render(<SiteHeader />);
    const nav = screen.getByRole('navigation', { name: 'منوی اصلی' });
    expect(within(nav).getByRole('link', { name: 'رستوران‌ها' })).toHaveAttribute('href', '/restaurants');
    expect(within(nav).getByRole('link', { name: 'ارتباط با ما' })).toHaveAttribute('href', '/support');
    expect(screen.queryByRole('button', { name: 'منو' })).toBeNull();
  });

  it('greets a signed-in customer by name and opens the account menu', async () => {
    open();
    as({ customer: 'in', user: user('سارا') });
    render(<SiteHeader />);
    expect(screen.queryByRole('link', { name: 'ورود' })).toBeNull();
    const button = screen.getByRole('button', { name: /سلام سارا عزیز/ });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'سفارش‌ها' })).toHaveAttribute('href', '/orders');
    expect(screen.getByRole('link', { name: 'حساب من' })).toHaveAttribute('href', '/account');
    await userEvent.keyboard('{Escape}');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveFocus();
  });

  it('does not greet an empty name', () => {
    open();
    as({ customer: 'in', user: user('') });
    render(<SiteHeader />);
    expect(screen.getByRole('button', { name: /حساب من/ })).toBeInTheDocument();
    expect(screen.queryByText(/عزیز/)).toBeNull();
  });

  it('gives a restaurant owner the panel link', () => {
    open();
    as({ owner: 'in' });
    render(<SiteHeader />);
    expect(screen.getByRole('link', { name: 'پنل رستوران' })).toHaveAttribute('href', '/panel');
    expect(screen.queryByRole('link', { name: 'ورود' })).toBeNull();
  });

  it('shows the cart count in Persian digits, and none for an empty cart', () => {
    open();
    render(<SiteHeader />);
    expect(screen.getByRole('link', { name: 'سبد خرید' }).textContent).toBe('');
    act(() => {
      const line = { foodId: 'f1', title: 'f', unitPrice: 1000, options: [], qty: 2 };
      useCart.getState().add({ id: 'r1', name: 'r' }, line);
    });
    expect(screen.getByRole('link', { name: 'سبد خرید، ۲ مورد' })).toHaveTextContent('۲');
  });

  it('opens the phone menu as a focus-trapped dialog and closes it with Escape', async () => {
    open();
    render(<SiteHeader />);
    expect(screen.queryByRole('link', { name: 'رستوران‌ها' })).toBeNull();
    const toggle = screen.getByRole('button', { name: 'منو' });
    await userEvent.click(toggle);
    expect(useRouter.getState().url).toBe('/?menu=1');
    const dialog = screen.getByRole('dialog', { name: 'منوی سایت' });
    expect(dialog).toHaveFocus();
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    const items = dialog.querySelectorAll<HTMLElement>('a, button');
    items[items.length - 1].focus();
    fireEvent.keyDown(items[items.length - 1], { key: 'Tab' });
    expect(items[0]).toHaveFocus();

    await act(async () => {
      fireEvent.keyDown(dialog, { key: 'Escape' });
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(toggle).toHaveFocus();
  });

  it('replaces the menu entry when a menu link is followed', async () => {
    open();
    render(<SiteHeader />);
    await userEvent.click(screen.getByRole('button', { name: 'منو' }));
    const length = window.history.length;
    await userEvent.click(screen.getByRole('link', { name: 'رستوران‌ها' }));
    expect(useRouter.getState().url).toBe('/restaurants');
    expect(window.history.length).toBe(length);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('has no accessibility violations, closed or open', async () => {
    open();
    const { container } = render(<SiteHeader />);
    expect(await axeViolations(container)).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'منو' }));
    expect(await axeViolations(container)).toEqual([]);
  });
});
