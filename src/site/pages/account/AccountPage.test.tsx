import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useSiteSession } from '../../auth/session';
import { initRouter, setAccessCheck, useRouter } from '../../router/router';
import AccountPage from './AccountPage';
import { BRAND } from '@/brand';

// KAN-187 (audit §7 #1–4): the design's account hub — profile card, grouped menu with badges, version.
let stop: () => void;
beforeEach(() => {
  useSiteSession.setState({
    customer: 'in',
    user: { id: 'u1', phone: '09131234567', name: 'امیر سالک', activeOrders: 2, unreadNotifications: 3 },
  });
  window.history.replaceState(null, '', '/account');
  setAccessCheck(() => true);
  stop = initRouter();
});
afterEach(() => {
  stop();
  cleanup();
});

describe('AccountPage', () => {
  it('shows the profile card and opens the edit page', () => {
    render(<AccountPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'حساب کاربری' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'امیر سالک' })).toBeTruthy();
    expect(screen.getByText('ا')).toBeTruthy();
    expect(screen.getByText('۰۹۱۳ ۱۲۳ ۴۵۶۷')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'ویرایش' }));
    expect(useRouter.getState().url).toBe('/account/edit');
  });

  it('lists the design menu with badges and opens «درباره ما و قوانین»', () => {
    render(<AccountPage />);
    expect(screen.getByRole('button', { name: /سفارش‌ها.*۲ فعال/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /اعلان‌ها.*۳/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /دعوت از دوستان.*هدیه/ })).toBeTruthy();
    for (const l of [
      'علاقه‌مندی‌ها',
      'آدرس‌های من',
      'کدهای تخفیف',
      'تنظیمات',
      'پشتیبانی و پرسش‌های متداول',
      `امتیاز دادن به ${BRAND.name}`,
    ])
      expect(screen.getByRole('button', { name: new RegExp(l) })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /درباره ما و قوانین/ }));
    expect(useRouter.getState().url).toBe('/about');
  });

  it('asks before signing out and shows the version under the logo', () => {
    render(<AccountPage />);
    fireEvent.click(screen.getByRole('button', { name: /خروج از حساب/ }));
    expect(useRouter.getState().url).toContain('dlg=logout');
    expect(screen.getByText(/^نسخه /)).toBeTruthy();
  });
});
