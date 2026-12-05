import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSiteSession } from '../../auth/session';
import { initRouter, setAccessCheck, useRouter } from '../../router/router';
import EditProfilePage from './EditProfilePage';
import FavoritesPage from './FavoritesPage';
import InvitePage from './InvitePage';
import RateAppPage from './RateAppPage';
import SettingsPage from './SettingsPage';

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
    if (path === '/favorites/restaurants') return { data: api.favs };
    if (path === '/me/settings') return { data: method === 'PUT' ? init?.body : api.settings };
    if (path === '/me/invite')
      return { data: { code: 'DOKOON-AMIR', link: 'https://dokoonapp.ir/i/AMIR', text: 'دکون' } };
    return {};
  };
  return {
    ...real,
    siteApi: () => ({ GET: log('GET'), PATCH: log('PATCH'), PUT: log('PUT'), DELETE: log('DELETE') }),
  };
});
vi.mock('../../config/site', () => ({
  siteConfig: { bazaarUrl: 'https://cafebazaar.ir/app/ir.dokoonapp', myketUrl: undefined },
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
  it('has no theme switch and saves a notification toggle', async () => {
    open('/account/settings');
    render(<SettingsPage />);
    const promos = await screen.findByRole('switch', { name: /تخفیف‌ها و پیشنهادها/ });
    expect(screen.queryByText(/تم|تیره|حالت شب/)).toBeNull();
    expect(screen.queryByRole('radiogroup', { name: 'تم' })).toBeNull();
    fireEvent.click(promos);
    await waitFor(() =>
      expect(api.calls.at(-1)).toEqual({
        method: 'PUT',
        path: '/me/settings',
        body: { notifyOrders: true, notifyPromos: true, notifyNews: false },
      }),
    );
  });
});

describe('favourites', () => {
  it('shows the empty state', async () => {
    open('/account/favorites');
    render(<FavoritesPage />);
    expect(await screen.findByText('هنوز رستورانی را نشان نکرده‌اید')).toBeTruthy();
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
      expect(share).toHaveBeenCalledWith({ title: 'دکون', text: 'دکون', url: 'https://dokoonapp.ir/i/AMIR' }),
    );

    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    fireEvent.click(screen.getByRole('button', { name: 'ارسال دعوت' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('دکون https://dokoonapp.ir/i/AMIR'));
  });
});

describe('rate app', () => {
  it('links only the stores set in the config', () => {
    open('/account/rate-app');
    render(<RateAppPage />);
    expect(screen.getByRole('link', { name: /بازار/ }).getAttribute('href')).toBe(
      'https://cafebazaar.ir/app/ir.dokoonapp',
    );
    expect(screen.queryByRole('link', { name: /مایکت/ })).toBeNull();
  });
});
