import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { server } from '@/mocks/node';
import { useToast } from '@/ui/toast';
import { db } from '../../mocks/db';
import { panelHandlers, resetPanelMockDb } from '../../mocks/handlers';
import { usePanelNav } from '../../nav/nav';
import { useHours, type WeekDay } from '../../state/hours';
import { signedIn, signedOut } from '../../test/session';
import { HoursScreen } from './HoursScreen';

// KAN-165: the site's hours page lets a day have up to three ranges (optional prop; app unchanged).
beforeEach(() => {
  server.use(...panelHandlers);
  resetPanelMockDb();
  useHours.getState().reset();
  useToast.setState({ toasts: [] });
  usePanelNav.getState().resetTo('account');
  usePanelNav.getState().push('hours');
  signedIn();
});
afterEach(() => signedOut());

const route = () => usePanelNav.getState().stack.at(-1)!;
const toastText = () => useToast.getState().toasts[0]?.text;

async function open(multiRange = true) {
  const user = userEvent.setup();
  render(<HoursScreen route={route()} multiRange={multiRange} />);
  await screen.findByRole('switch', { name: 'باز بودن در شنبه' });
  return user;
}

describe('hours with several ranges (site)', () => {
  it('adds a second range, refuses an overlap, then saves both', async () => {
    const user = await open();
    await user.selectOptions(screen.getByRole('combobox', { name: 'ساعت پایان شنبه' }), '15:00');
    await user.click(screen.getByRole('button', { name: 'افزودن بازه‌ی دیگر به شنبه' }));
    const from2 = screen.getByRole('combobox', { name: 'ساعت شروع بازه‌ی ۲ شنبه' });
    const to2 = screen.getByRole('combobox', { name: 'ساعت پایان بازه‌ی ۲ شنبه' });
    await user.selectOptions(from2, '14:00');
    await user.selectOptions(to2, '18:00');
    expect(screen.getByRole('alert')).toHaveTextContent('بازه‌های این روز هم‌پوشانی دارند');
    const save = screen.getByRole('button', { name: 'ذخیره‌ی ساعت کاری' });
    expect(save).toBeDisabled();

    await user.selectOptions(from2, '22:00');
    await user.selectOptions(to2, '02:00');
    expect(screen.queryByRole('alert')).toBeNull();
    await user.click(save);
    await waitFor(() => expect(route().screen).toBe('account'));
    expect((db.hours.find((d) => d.day === 0) as WeekDay).ranges).toEqual([
      { from: expect.any(String), to: '15:00' },
      { from: '22:00', to: '02:00' },
    ]);
  });

  it('a removed range is gone; at most three ranges', async () => {
    const user = await open();
    const add = () => screen.getByRole('button', { name: 'افزودن بازه‌ی دیگر به شنبه' });
    await user.click(add());
    await user.click(add());
    expect(screen.queryByRole('button', { name: 'افزودن بازه‌ی دیگر به شنبه' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'حذف بازه‌ی ۳ شنبه' }));
    await user.click(screen.getByRole('button', { name: 'حذف بازه‌ی ۲ شنبه' }));
    expect(screen.queryByRole('combobox', { name: 'ساعت شروع بازه‌ی ۲ شنبه' })).toBeNull();
  });

  it('a 422 from the server is shown as a toast and the page stays', async () => {
    const user = await open();
    server.use(
      http.put('*/v1/r/hours', () =>
        HttpResponse.json({ code: 'VALIDATION', message: 'ساعت‌ها پذیرفته نشد' }, { status: 422 }),
      ),
    );
    await user.selectOptions(screen.getByRole('combobox', { name: 'ساعت پایان شنبه' }), '22:00');
    await user.click(screen.getByRole('button', { name: 'ذخیره‌ی ساعت کاری' }));
    await waitFor(() => expect(toastText()).toBe('ساعت‌ها پذیرفته نشد'));
    expect(route().screen).toBe('hours');
  });

  it('the restaurant app has no extra ranges', async () => {
    await open(false);
    expect(screen.queryByRole('button', { name: 'افزودن بازه‌ی دیگر به شنبه' })).toBeNull();
  });
});
