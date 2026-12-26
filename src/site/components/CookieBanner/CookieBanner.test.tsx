import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useToast } from '@/ui/toast';
import { SITE_CONSENT_KEY, useConsent } from '../../consent/consent';
import { initRouter, openOverlay, useRouter } from '../../router/router';
import { axeViolations } from '../../test/axe';
import { CookieBanner, CookieSettings } from './CookieBanner';
import { BRAND } from '@/brand';

const props = {
  title: 'درباره‌ی کوکی‌ها',
  text: `${BRAND.name} برای سبد خرید و ورود از کوکی‌های ضروری استفاده می‌کند.`,
  more: { label: 'توضیح بیشتر', href: '/cookies' },
};
const banner = () => screen.queryByRole('dialog', { name: props.title });
const settings = () => screen.queryByRole('dialog', { name: 'تنظیمات کوکی' });
const ui = () => (
  <>
    <CookieBanner {...props} />
    <CookieSettings />
  </>
);

let stop: () => void;
beforeEach(() => {
  localStorage.clear();
  useConsent.getState().reset();
  useToast.setState({ toasts: [] });
  window.history.replaceState(null, '', '/');
  stop = initRouter();
});
afterEach(() => {
  cleanup();
  stop();
});

// KAN-132 → KAN-183 (D-189, overrides D-160): three choices and a settings dialog, as in the design.
describe('CookieBanner', () => {
  it('offers «قبول همه», «فقط ضروری» and «تنظیمات», and links to the cookie policy', async () => {
    const { container } = render(ui());
    const bar = banner()!;
    expect(
      within(bar)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['قبول همه', 'فقط ضروری', 'تنظیمات']);
    expect(within(bar).getByRole('link', { name: 'توضیح بیشتر' })).toHaveAttribute('href', '/cookies');
    expect(await axeViolations(container)).toEqual([]);
  });

  it('«قبول همه» stores all and closes for good', async () => {
    const first = render(ui());
    await userEvent.click(screen.getByRole('button', { name: 'قبول همه' }));
    expect(banner()).toBeNull();
    expect(localStorage.getItem(SITE_CONSENT_KEY)).toBe('all');
    first.unmount();
    render(ui());
    expect(banner()).toBeNull();
  });

  it('«فقط ضروری» stores necessary only', async () => {
    render(ui());
    await userEvent.click(screen.getByRole('button', { name: 'فقط ضروری' }));
    expect(banner()).toBeNull();
    expect(useConsent.getState().choice).toBe('necessary');
  });

  it('«تنظیمات» opens the settings dialog in place of the bar', async () => {
    render(ui());
    await userEvent.click(screen.getByRole('button', { name: 'تنظیمات' }));
    expect(useRouter.getState().url).toBe('/?dlg=cookies');
    expect(banner()).toBeNull();
    expect(settings()).toHaveFocus();
  });
});

describe('CookieSettings', () => {
  it('keeps essential cookies on and saves the analytics choice', async () => {
    const { container } = render(ui());
    act(() => openOverlay('dlg', 'cookies'));
    const dialog = settings()!;
    const essential = within(dialog).getByRole('switch', { name: 'ضروری' });
    expect(essential).toBeChecked();
    expect(essential).toBeDisabled();
    const analytics = within(dialog).getByRole('switch', { name: 'تحلیلی' });
    expect(analytics).not.toBeChecked();
    expect(await axeViolations(container)).toEqual([]);

    await userEvent.click(analytics);
    expect(analytics).toBeChecked();
    await userEvent.click(within(dialog).getByRole('button', { name: 'ذخیره‌ی انتخاب' }));
    expect(useConsent.getState().choice).toBe('all');
    expect(useToast.getState().toasts[0]?.text).toBe('انتخاب شما ذخیره شد');
    await act(() => new Promise((r) => setTimeout(r, 20)));
    expect(settings()).toBeNull();
    expect(banner()).toBeNull();
  });

  it('shows the saved choice and saves «necessary» when analytics is turned off', async () => {
    useConsent.getState().choose('all');
    render(ui());
    act(() => openOverlay('dlg', 'cookies'));
    const analytics = screen.getByRole('switch', { name: 'تحلیلی' });
    expect(analytics).toBeChecked();
    await userEvent.click(analytics);
    await userEvent.click(screen.getByRole('button', { name: 'ذخیره‌ی انتخاب' }));
    expect(useConsent.getState().choice).toBe('necessary');
  });

  it('«بستن» closes without saving, and the bar comes back for a first visit', async () => {
    render(ui());
    await userEvent.click(screen.getByRole('button', { name: 'تنظیمات' }));
    await userEvent.click(screen.getByRole('switch', { name: 'تحلیلی' }));
    await userEvent.click(screen.getByRole('button', { name: 'بستن' }));
    await act(() => new Promise((r) => setTimeout(r, 20)));
    expect(settings()).toBeNull();
    expect(useConsent.getState().choice).toBeNull();
    expect(banner()).not.toBeNull();
  });
});
