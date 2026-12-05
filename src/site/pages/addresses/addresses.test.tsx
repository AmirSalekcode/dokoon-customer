import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useSiteAddresses } from '../../addresses/useSiteAddresses';
import { bindSession, resetSiteSession, useSiteSession } from '../../auth/session';
import { initRouter, useRouter } from '../../router/router';
import AddAddressPage from './AddAddressPage';
import AddressesPage from './AddressesPage';

// KAN-152 (S6.2): add an address on the map and delete one, against the MSW customer API.
let stop: () => void;
beforeEach(() => {
  resetSiteSession();
  useSiteSession.setState({ customer: 'in' });
  useSiteAddresses.getState().clear();
});
afterEach(() => {
  stop();
  cleanup();
});
const open = (url: string) => {
  window.history.replaceState(null, '', url);
  const unbind = bindSession();
  const stopRouter = initRouter();
  stop = () => {
    stopRouter();
    unbind();
  };
};

describe('addresses on the site', () => {
  it('shows the empty state with «افزودن آدرس»', async () => {
    open('/addresses');
    render(<AddressesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'افزودن آدرس جدید' }));
    expect(useRouter.getState().url).toBe('/addresses/new');
  });

  it('adds an address with coordinates, then deletes it after a confirmation', async () => {
    open('/addresses/new');
    const view = render(<AddAddressPage />);
    await screen.findByText(/نقشه‌ی نشان/);
    fireEvent.change(screen.getByLabelText('آدرس کامل'), { target: { value: 'خیابان امام، کوچه‌ی ۱۲' } });
    fireEvent.change(screen.getByLabelText('نام گیرنده'), { target: { value: 'امیر' } });
    fireEvent.change(screen.getByLabelText('موبایل گیرنده'), { target: { value: '09131234567' } });
    const save = screen.getByRole('button', { name: 'ذخیره‌ی آدرس' });
    await waitFor(() => expect(save.hasAttribute('disabled')).toBe(false));
    fireEvent.click(save);
    await waitFor(() => expect(useSiteAddresses.getState().list).toHaveLength(1));
    const saved = useSiteAddresses.getState().list[0];
    expect(saved.location).toEqual({ lat: expect.any(Number), lng: expect.any(Number) });
    expect(saved).not.toHaveProperty('provider');
    view.unmount();
    stop();

    open('/addresses');
    render(<AddressesPage />);
    const list = await screen.findByRole('list', { name: 'آدرس‌های من' });
    fireEvent.click(within(list).getByRole('button', { name: /حذف خانه/ }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'حذف' }));
    await screen.findByText('هنوز آدرسی ثبت نکرده‌اید');
  });

  it('shows the error when the server says the point is outside the zone', async () => {
    open('/addresses/new');
    render(<AddAddressPage />);
    await screen.findByText(/نقشه‌ی نشان/);
    // The far corner of the map is outside the mock service zone.
    const map = screen.getByRole('application', { name: /نقشه برای انتخاب محل تحویل/ });
    Object.defineProperty(map, 'getBoundingClientRect', {
      value: () => ({ left: 0, top: 0, width: 100, height: 100 }),
    });
    fireEvent.click(map, { clientX: 1, clientY: 1 });
    expect(await screen.findByText(/خارج از محدوده/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'ذخیره‌ی آدرس' }).hasAttribute('disabled')).toBe(true);
  });
});
