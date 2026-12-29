import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { server } from '@/mocks/node';
import { CourierApp } from '../CourierApp';
import { bootCourier } from '../auth/flow';
import { fleetHandlers, MOCK_MANAGER_PHONE, resetFleetMock } from '../mocks/fleet';
import { courierHandlers } from '../mocks/handlers';
import { useCourierNav } from '../nav/nav';
import { isFleetDevice } from './api';

// D-257: the fleet manager signs in inside the courier app and manages the fleet's couriers.
beforeEach(() => {
  server.use(...courierHandlers, ...fleetHandlers);
  resetFleetMock();
  localStorage.clear();
  act(() => useCourierNav.getState().resetTo('login'));
});
const top = () => useCourierNav.getState().stack.at(-1)!.screen;

async function signIn(phone: string) {
  const user = userEvent.setup();
  render(<CourierApp />);
  await user.click(await screen.findByRole('button', { name: 'مدیر ناوگان هستم' }));
  await user.type(screen.getAllByLabelText('شماره‌ی موبایل').at(-1)!, phone);
  await user.click(screen.getByRole('button', { name: 'دریافت کد تأیید' }));
  await user.type(await screen.findByLabelText('کد ۴ رقمی'), '1234');
  return user;
}

describe('fleet manager', () => {
  it('signs in, adds a courier, switches one off and signs out', async () => {
    const user = await signIn(MOCK_MANAGER_PHONE);
    expect(await screen.findByRole('heading', { level: 1, name: 'ناوگان مرکز' })).toBeInTheDocument();
    expect(isFleetDevice()).toBe(true);
    await user.type(screen.getByLabelText('نام پیک'), 'علی رضایی');
    await user.type(screen.getByLabelText('شماره‌ی موبایل پیک'), '09131112233');
    await user.click(screen.getByRole('button', { name: 'افزودن' }));
    expect(await screen.findByText('علی رضایی')).toBeInTheDocument();
    expect(screen.getByText('۲ پیک، ۲ فعال')).toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: 'رضا احمدی' }));
    expect(await screen.findByText('۲ پیک، ۱ فعال')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'خروج' }));
    await waitFor(() => expect(top()).toBe('login'));
    expect(isFleetDevice()).toBe(false);
  });

  it('a number that manages no fleet is told so and stays on the code step', async () => {
    await signIn('09139999999');
    expect(await screen.findByText(/مدیر هیچ ناوگانی نیست/)).toBeInTheDocument();
    expect(top()).toBe('login');
  });

  it('opens the drivers page again on the same device; an ended session leads to login', async () => {
    localStorage.setItem('dkc-fleet', '1');
    render(<CourierApp />);
    await act(() => bootCourier());
    await waitFor(() => expect(top()).toBe('login'));
    expect(isFleetDevice()).toBe(false);
  });
});
