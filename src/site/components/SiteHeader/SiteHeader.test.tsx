import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@/api/types';
import { useCart } from '@/cart/cart';
import { resetSiteSession, useSiteSession } from '../../auth/session';
import { useSiteCity } from '../../lib/city';
import { initRouter, useRouter } from '../../router/router';
import { axeViolations } from '../../test/axe';
import { fakeMedia } from '../../test/fakeMedia';
import { SiteHeader } from './SiteHeader';

// KAN-138 (S3.1) + KAN-181 (design parity, D-190): floating header with city picker, inline search, cart,
// sign-in / name button and the phone panel.
const cities = vi.hoisted(() => ({
  data: [
    { id: 'c1', name: 'شهرضا' },
    { id: 'c2', name: 'نائین' },
  ] as { id: string; name: string }[] | undefined,
}));
vi.mock('../../lib/publicData', () => ({
  useCities: () => ({ data: cities.data, loading: false, error: null }),
}));

const DESKTOP = { '(min-width: 1121px)': true, '(min-width: 961px)': true };
const TABLET = { '(min-width: 961px)': true };
const user = (name: string) => ({ id: 'u1', name, phone: '09120000000' }) as unknown as User;

let stop: () => void;
const open = (url = '/') => {
  window.history.replaceState(null, '', url);
  stop = initRouter();
};
const as = (patch: Partial<ReturnType<typeof useSiteSession.getState>>) =>
  useSiteSession.setState({ customer: 'out', owner: 'out', user: null, ...patch });

beforeEach(() => {
  localStorage.clear();
  resetSiteSession();
  useCart.getState().clear();
  useSiteCity.setState({ cityId: undefined });
  cities.data = [
    { id: 'c1', name: 'شهرضا' },
    { id: 'c2', name: 'نائین' },
  ];
  as({});
});
afterEach(() => {
  cleanup();
  stop();
  vi.unstubAllGlobals();
});

describe('SiteHeader', () => {
  it('shows a guest «ورود / ثبت‌نام» without opening anything', () => {
    open();
    render(<SiteHeader />);
    expect(screen.getByRole('link', { name: 'ورود / ثبت‌نام' })).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('link', { name: /پنل/ })).toBeNull();
  });

  it('returns to the current page after sign-in', () => {
    open('/offers');
    render(<SiteHeader />);
    expect(screen.getByRole('link', { name: 'ورود / ثبت‌نام' })).toHaveAttribute(
      'href',
      '/login?after=%2Foffers',
    );
  });

  it('shows the design navigation inline on wide screens, install and FAQ as home sections', () => {
    fakeMedia(DESKTOP);
    open();
    render(<SiteHeader />);
    const nav = screen.getByRole('navigation', { name: 'منوی اصلی' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((a) => a.textContent)).toEqual([
      'رستوران‌ها',
      'تخفیف‌ها',
      'نصب اپ',
      'ارتباط با ما',
      'سؤالات پرتکرار',
    ]);
    expect(within(nav).getByRole('link', { name: 'نصب اپ' })).toHaveAttribute('href', '/#install');
    expect(within(nav).getByRole('link', { name: 'سؤالات پرتکرار' })).toHaveAttribute('href', '/#faq');
    expect(screen.queryByRole('button', { name: 'منو' })).toBeNull();
  });

  it('hides the inline navigation below 1121px but keeps search and city', () => {
    fakeMedia(TABLET);
    open();
    render(<SiteHeader />);
    expect(screen.queryByRole('navigation', { name: 'منوی اصلی' })).toBeNull();
    expect(screen.getByRole('searchbox', { name: 'جست‌وجو' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'انتخاب شهر، شهرضا' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'منو' })).toBeInTheDocument();
  });

  // D-191 (KAN-185): the owner approved q on GET /restaurants, so the search lands on the list as in the design.
  it('sends the header search to the restaurant list', async () => {
    fakeMedia(DESKTOP);
    open();
    render(<SiteHeader />);
    await userEvent.type(screen.getByRole('searchbox', { name: 'جست‌وجو' }), 'کباب');
    await userEvent.click(screen.getByRole('button', { name: 'جست‌وجو' }));
    expect(useRouter.getState().match).toMatchObject({ name: 'restaurants', query: { q: 'کباب' } });
  });

  it('does not search for an empty query', async () => {
    fakeMedia(DESKTOP);
    open();
    render(<SiteHeader />);
    await userEvent.click(screen.getByRole('button', { name: 'جست‌وجو' }));
    expect(useRouter.getState().url).toBe('/');
  });

  it('picks the city from the server list and remembers it', async () => {
    fakeMedia(DESKTOP);
    open();
    render(<SiteHeader />);
    const picker = screen.getByRole('button', { name: 'انتخاب شهر، شهرضا' });
    expect(picker).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(picker);
    expect(picker).toHaveAttribute('aria-expanded', 'true');
    const list = screen.getByRole('list', { name: 'شهرها' });
    expect(within(list).getByRole('button', { name: 'شهرضا' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(within(list).getByRole('button', { name: 'نائین' }));
    expect(useSiteCity.getState().cityId).toBe('c2');
    expect(screen.queryByRole('list', { name: 'شهرها' })).toBeNull();
    expect(screen.getByRole('button', { name: 'انتخاب شهر، نائین' })).toHaveFocus();
  });

  it('closes the city list with Escape', async () => {
    fakeMedia(DESKTOP);
    open();
    render(<SiteHeader />);
    const picker = screen.getByRole('button', { name: 'انتخاب شهر، شهرضا' });
    await userEvent.click(picker);
    await userEvent.keyboard('{Escape}');
    expect(picker).toHaveAttribute('aria-expanded', 'false');
    expect(picker).toHaveFocus();
  });

  it('has no city picker without cities', () => {
    cities.data = undefined;
    fakeMedia(DESKTOP);
    open();
    render(<SiteHeader />);
    expect(screen.queryByRole('button', { name: /انتخاب شهر/ })).toBeNull();
  });

  it('shows a signed-in customer a button with their name that opens the account', () => {
    open();
    as({ customer: 'in', user: user('سارا') });
    render(<SiteHeader />);
    expect(screen.queryByRole('link', { name: 'ورود / ثبت‌نام' })).toBeNull();
    expect(screen.getByRole('link', { name: 'سارا' })).toHaveAttribute('href', '/account');
    expect(screen.queryByRole('button', { name: /منوی حساب/ })).toBeNull();
  });

  it('names the account button without a name', () => {
    open();
    as({ customer: 'in', user: user('') });
    render(<SiteHeader />);
    expect(screen.getByRole('link', { name: 'حساب کاربری' })).toHaveAttribute('href', '/account');
  });

  it('gives a restaurant owner the panel link', () => {
    open();
    as({ owner: 'in' });
    render(<SiteHeader />);
    expect(screen.getByRole('link', { name: 'پنل رستوران' })).toHaveAttribute('href', '/panel');
    expect(screen.queryByRole('link', { name: 'ورود / ثبت‌نام' })).toBeNull();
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

  it('opens the phone panel with search, city chips and links; Escape closes it', async () => {
    open();
    render(<SiteHeader />);
    expect(screen.queryByRole('link', { name: 'رستوران‌ها' })).toBeNull();
    const toggle = screen.getByRole('button', { name: 'منو' });
    await userEvent.click(toggle);
    expect(useRouter.getState().url).toBe('/?menu=1');
    const panel = screen.getByRole('dialog', { name: 'منوی سایت' });
    expect(panel).toHaveFocus();
    expect(within(panel).getByRole('searchbox', { name: 'جست‌وجو' })).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'نائین' })).toHaveAttribute('aria-pressed', 'false');
    expect(within(panel).getByRole('link', { name: 'نصب اپ' })).toHaveAttribute('href', '/#install');

    const items = panel.querySelectorAll<HTMLElement>('a, button, input');
    items[items.length - 1].focus();
    fireEvent.keyDown(items[items.length - 1], { key: 'Tab' });
    expect(items[0]).toHaveFocus();

    await act(async () => {
      fireEvent.keyDown(panel, { key: 'Escape' });
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(toggle).toHaveFocus();
  });

  it('picks a city from the phone panel', async () => {
    open();
    render(<SiteHeader />);
    await userEvent.click(screen.getByRole('button', { name: 'منو' }));
    await userEvent.click(screen.getByRole('button', { name: 'نائین' }));
    expect(useSiteCity.getState().cityId).toBe('c2');
    expect(screen.getByRole('button', { name: 'نائین' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('replaces the menu entry when a panel link is followed', async () => {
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
