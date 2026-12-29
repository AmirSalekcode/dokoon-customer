import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { server } from '@/mocks/node';
import { useToast } from '@/ui/toast';
import { db } from '../mocks/db';
import { panelHandlers, resetPanelMockDb } from '../mocks/handlers';
import { usePanelNav } from '../nav/nav';
import { PanelShell } from '../shell/PanelShell';
import { useOrders } from '../state/orders';
import { useRestaurant } from '../state/restaurant';
import { useSettings } from '../state/settings';
import { signedIn } from '../test/session';
import { BRAND } from '@/brand';

// KAN-276 (D-248): «پیک خودم امروز در دسترس نیست» switch + `fallbackToLoghmechi`.
beforeEach(() => {
  server.use(...panelHandlers);
  resetPanelMockDb();
  localStorage.clear();
  signedIn();
  useToast.setState({ toasts: [] });
  useRestaurant.setState({ profile: null, status: 'idle', switching: false });
  useOrders.getState().reset();
  useSettings.getState().reset();
  usePanelNav.getState().resetTo('orders');
});

const own = () => {
  db.settings = {
    ...db.settings,
    deliveryProvider: 'RESTAURANT',
    ownCourierFee: 20000,
    ownCourierRadiusKm: 4,
  };
};
async function boot() {
  render(<PanelShell />);
  await screen.findByRole('heading', { level: 1, name: 'کبابی سنتی زاگرس' });
}
const sw = () => screen.findByRole('switch', { name: 'پیک خودم امروز در دسترس نیست' });

describe('header switch', () => {
  it('is hidden for a restaurant that uses the Dokoon courier', async () => {
    await boot();
    await waitFor(() => expect(useSettings.getState().status).toBe('ready'));
    expect(screen.queryByRole('switch', { name: 'پیک خودم امروز در دسترس نیست' })).toBeNull();
  });

  it('turning it on asks first, explains the fallback, then saves and shows until when', async () => {
    own();
    await boot();
    const user = userEvent.setup();
    expect(await sw()).toHaveAttribute('aria-checked', 'false');
    await user.click(await sw());
    const dlg = screen.getByRole('alertdialog', { name: 'پیک شما امروز در دسترس نیست؟' });
    expect(dlg).toHaveTextContent(`با پیک ${BRAND.name} ارسال می‌شوند`);
    await user.click(within(dlg).getByRole('button', { name: 'بله، در دسترس نیست' }));
    await waitFor(() => expect(db.settings.ownCourierAvailableToday).toBe(false));
    await waitFor(() =>
      expect(screen.getByRole('switch', { name: 'پیک خودم امروز در دسترس نیست' })).toHaveAttribute(
        'aria-checked',
        'true',
      ),
    );
    expect(screen.getByRole('switch', { name: 'پیک خودم امروز در دسترس نیست' })).toHaveTextContent(/تا ساعت/);
  });

  it('cancelling the dialog changes nothing', async () => {
    own();
    await boot();
    const user = userEvent.setup();
    await user.click(await sw());
    await user.click(screen.getByRole('button', { name: 'انصراف' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(db.settings.ownCourierAvailableToday).toBe(true);
  });

  it('turning it off again needs no dialog', async () => {
    own();
    db.settings = {
      ...db.settings,
      ownCourierAvailableToday: false,
      ownCourierUnavailableUntil: '2026-12-23T20:30:00Z',
    };
    await boot();
    const user = userEvent.setup();
    await waitFor(async () => expect(await sw()).toHaveAttribute('aria-checked', 'true'));
    await user.click(await sw());
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await waitFor(() => expect(db.settings.ownCourierAvailableToday).toBe(true));
  });

  it('pickup-only wording when the fallback is off', async () => {
    own();
    db.settings = { ...db.settings, fallbackToLoghmechi: false };
    await boot();
    await userEvent.setup().click(await sw());
    expect(screen.getByRole('alertdialog')).toHaveTextContent('فقط گزینه‌ی تحویل حضوری');
  });
});

describe('fallbackToLoghmechi setting', () => {
  async function openDelivery() {
    await boot();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'حساب' }));
    await user.click(await screen.findByRole('button', { name: /تنظیمات تحویل و پرداخت/ }));
    await screen.findByRole('radiogroup', { name: 'روش ارسال' });
    return user;
  }

  it('shows only for the own courier and saves with the settings', async () => {
    own();
    const user = await openDelivery();
    const row = screen.getByRole('switch', { name: `جایگزینی با پیک ${BRAND.name}` });
    expect(row).toHaveAttribute('aria-checked', 'true');
    await user.click(row);
    await user.click(screen.getByRole('button', { name: 'ذخیره‌ی تنظیمات' }));
    await waitFor(() => expect(db.settings.fallbackToLoghmechi).toBe(false));
  });

  it('is absent for the Dokoon courier', async () => {
    await openDelivery();
    expect(screen.queryByRole('switch', { name: `جایگزینی با پیک ${BRAND.name}` })).toBeNull();
  });
});
