import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTheme } from '@/theme/theme';
import { useSiteSession } from '../../auth/session';
import { useSiteCity } from '../../lib/city';
import { initRouter, setAccessCheck, useRouter } from '../../router/router';
import EditProfilePage from './EditProfilePage';
import FavoritesPage from './FavoritesPage';
import InvitePage from './InvitePage';
import RateAppPage from './RateAppPage';
import SettingsPage from './SettingsPage';
import { BRAND } from '@/brand';

// KAN-158 (S7.4): the customer's account pages on the site.
const api = vi.hoisted(() => ({
  calls: [] as { method: string; path: string; body?: unknown }[],
  patch: {} as { data?: unknown; error?: unknown },
  favs: [] as Record<string, unknown>[],
  settings: { notifyOrders: true, notifyPromos: false, notifyNews: false },
}));
vi.mock('../../auth/session', async (orig) => {
  const real = await orig<typeof import('../../auth/session')>();
  const log = (method: string) => async (path: string, init?: { body?: unknown }) => {
    api.calls.push({ method, path, body: init?.body });
    if (method === 'PATCH') return api.patch;
    if (path === '/favorites/restaurants') return { data: { items: api.favs, nextCursor: null } };
    if (path === '/cities')
      return {
        data: [
          { id: 'c1', name: 'شهرضا' },
          { id: 'c2', name: 'اصفهان' },
        ],
      };
    if (path === '/me/settings') return { data: method === 'PUT' ? init?.body : api.settings };
    if (path === '/me/invite')
      return { data: { code: 'DOKOON-AMIR', link: 'https://loghmechiapp.ir/i/AMIR', text: BRAND.name } };
    return {};
  };
  return {
    ...real,
    siteApi: () => ({ GET: log('GET'), PATCH: log('PATCH'), PUT: log('PUT'), DELETE: log('DELETE') }),
  };
});
vi.mock('../../config/site', () => ({
  siteConfig: { bazaarUrl: 'https://cafebazaar.ir/app/ir.loghmechiapp', myketUrl: undefined },
}));

let stop: () => void;
const open = (url: string) => {
  window.history.replaceState(null, '', url);
  setAccessCheck(() => true);
  stop = initRouter();
};
beforeEach(() => {
  api.calls = [];
  api.patch = {};
  api.favs = [];
  useSiteSession.setState({ customer: 'in', user: { id: 'u1', phone: '09131234567', name: 'امیر' } });
});
afterEach(() => {
  stop();
  cleanup();
});

describe('edit profile', () => {
  it('saves the name and updates the session (the header greeting)', async () => {
    api.patch = { data: { id: 'u1', phone: '09131234567', name: 'امیر سالک' } };
    open('/account/edit');
    render(<EditProfilePage />);
    expect((screen.getByLabelText('شماره‌ی موبایل') as HTMLInputElement).readOnly).toBe(true);
    fireEvent.change(screen.getByLabelText('نام و نام خانوادگی'), { target: { value: ' امیر   سالک ' } });
    fireEvent.click(screen.getByRole('button', { name: 'ذخیره' }));
    await waitFor(() => expect(useSiteSession.getState().user?.name).toBe('امیر سالک'));
    expect(api.calls).toEqual([{ method: 'PATCH', path: '/me', body: { name: 'امیر سالک' } }]);
    expect(useRouter.getState().url).toBe('/account');
  });

  it('a 422 from the server is shown beside the field', async () => {
    api.patch = {
      error: {
        code: 'VALIDATION',
        message: 'اطلاعات درست نیست',
        details: { fields: { name: 'این نام مجاز نیست' } },
      },
    };
    open('/account/edit');
    render(<EditProfilePage />);
    fireEvent.change(screen.getByLabelText('نام و نام خانوادگی'), { target: { value: 'ادمین' } });
    fireEvent.click(screen.getByRole('button', { name: 'ذخیره' }));
    expect(await screen.findByText('این نام مجاز نیست')).toBeTruthy();
    expect(screen.getByLabelText('نام و نام خانوادگی').getAttribute('aria-invalid')).toBe('true');
    expect(useSiteSession.getState().user?.name).toBe('امیر');
  });
});

describe('settings', () => {
  it('saves a notification toggle', async () => {
    open('/account/settings');
    render(<SettingsPage />);
    const promos = await screen.findByRole('switch', { name: /تخفیف‌ها و پیشنهادها/ });
    fireEvent.click(promos);
    await waitFor(() =>
      expect(api.calls.at(-1)).toEqual({
        method: 'PUT',
        path: '/me/settings',
        body: { notifyOrders: true, notifyPromos: true, notifyNews: false },
      }),
    );
  });

  // KAN-187 (audit §7 #8): the design's «نمایش» (theme, D-188) and «عمومی» (city, language) sections.
  it('has the display and general sections: dark mode, city and language', async () => {
    useTheme.getState().setMode('light');
    open('/account/settings');
    render(<SettingsPage />);
    for (const h of ['نمایش', 'اعلان‌ها', 'عمومی'])
      expect(screen.getByRole('heading', { name: h })).toBeTruthy();
    const dark = screen.getByRole('switch', { name: /حالت تیره/ });
    fireEvent.click(dark);
    expect(useTheme.getState().theme).toBe('dark');
    const city = await screen.findByRole('button', { name: 'اصفهان' });
    fireEvent.click(city);
    expect(useSiteCity.getState().cityId).toBe('c2');
    expect(city.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('فارسی')).toBeTruthy();
  });
});

describe('favourites', () => {
  it('shows the empty state', async () => {
    open('/account/favorites');
    render(<FavoritesPage />);
    expect(await screen.findByText('هنوز علاقه‌مندی ندارید')).toBeTruthy();
    expect(screen.getByText('با زدن قلب روی رستوران‌ها، آن‌ها را اینجا نگه می‌دارید.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'دیدن رستوران‌ها' }));
    expect(useRouter.getState().url).toBe('/restaurants');
  });

  it('lists favourite restaurants and removes one', async () => {
    api.favs = [
      { id: 'naghsh', name: 'نقش‌جهان', isFavorite: true },
      { id: 'burger', name: 'برگر لاین', isFavorite: true },
    ];
    open('/account/favorites');
    render(<FavoritesPage />);
    const list = await screen.findByRole('list', { name: 'رستوران‌های محبوب' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'حذف نقش‌جهان از علاقه‌مندی‌ها' }));
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(1));
    expect(api.calls.at(-1)).toEqual({
      method: 'DELETE',
      path: '/favorites/restaurants/{id}',
      body: undefined,
    });
  });
});

describe('invite', () => {
  it('shares with the Web Share API, or copies the link', async () => {
    const share = vi.fn(async () => {});
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    open('/account/invite');
    render(<InvitePage />);
    expect(await screen.findByText('DOKOON-AMIR')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'ارسال دعوت' }));
    await waitFor(() =>
      expect(share).toHaveBeenCalledWith({
        title: BRAND.name,
        text: BRAND.name,
        url: 'https://loghmechiapp.ir/i/AMIR',
      }),
    );

    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    fireEvent.click(screen.getByRole('button', { name: 'ارسال دعوت' }));
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(`${BRAND.name} https://loghmechiapp.ir/i/AMIR`),
    );
  });
});

describe('rate app', () => {
  it('links only the stores set in the config', () => {
    open('/account/rate-app');
    render(<RateAppPage />);
    expect(screen.getByRole('link', { name: /بازار/ }).getAttribute('href')).toBe(
      'https://cafebazaar.ir/app/ir.loghmechiapp',
    );
    expect(screen.queryByRole('link', { name: /مایکت/ })).toBeNull();
  });
});
