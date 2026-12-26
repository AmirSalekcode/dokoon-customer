import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { useTheme } from '@/theme/theme';
import { PanelHeader } from './PanelHeader';
import { BRAND } from '@/brand';

describe('PanelHeader (KAN-159)', () => {
  it('shows the logo with an alt name and the four menu items', () => {
    render(
      <>
        <svg>
          <symbol id="dk-logo" />
        </svg>
        <PanelHeader section="orders" />
      </>,
    );
    expect(screen.getByRole('img', { name: BRAND.name })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'بخش‌های پنل' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((a) => a.textContent)).toEqual(['سفارش‌ها', 'منو', 'گزارش‌ها', 'حساب و تنظیمات']);
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      '/panel',
      '/panel/menu',
      '/panel/reports',
      '/panel/account',
    ]);
  });

  it('marks only the active section', () => {
    render(<PanelHeader section="reports" />);
    const links = screen.getAllByRole('link', { current: 'page' });
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveTextContent('گزارش‌ها');
  });

  it('shows the restaurant name when it is known', () => {
    render(<PanelHeader section="orders" name="کباب‌سرای نمونه" />);
    expect(screen.getByText('کباب‌سرای نمونه')).toBeInTheDocument();
  });
});

describe('PanelHeader shift controls (KAN-160)', () => {
  it('shows the open/closed switch and calls back; busy disables it', async () => {
    const onToggle = vi.fn();
    const { rerender } = render(<PanelHeader section="orders" open onToggle={onToggle} />);
    const sw = screen.getByRole('switch', { name: 'باز یا بسته بودن رستوران' });
    expect(sw).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(sw);
    expect(onToggle).toHaveBeenCalledTimes(1);
    rerender(<PanelHeader section="orders" open={false} busy onToggle={onToggle} />);
    expect(screen.getByRole('switch', { name: 'باز یا بسته بودن رستوران' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    expect(screen.getByRole('switch', { name: 'باز یا بسته بودن رستوران' })).toBeDisabled();
  });

  it('has no switch or connection badge until the shift is running', () => {
    render(<PanelHeader section="orders" />);
    expect(screen.queryByRole('switch', { name: 'باز یا بسته بودن رستوران' })).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('shows the live connection and a retry button when it is down', async () => {
    const onRetry = vi.fn();
    const { rerender } = render(<PanelHeader section="orders" live="open" onRetry={onRetry} />);
    expect(screen.getByRole('status')).toHaveTextContent('متصل');
    rerender(<PanelHeader section="orders" live="connecting" onRetry={onRetry} />);
    expect(screen.getByRole('status')).toHaveTextContent('در حال اتصال');
    rerender(<PanelHeader section="orders" live="down" onRetry={onRetry} />);
    expect(screen.getByRole('status')).toHaveTextContent('قطع شد');
    await userEvent.click(screen.getByRole('button', { name: 'تلاش دوباره' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  // KAN-190 (audit §10): the design's way back to the customer site and the dark switch (D-188).
  it('links back to the customer site and switches the dark theme', async () => {
    useTheme.getState().setMode('light');
    render(<PanelHeader section="orders" />);
    expect(screen.getByRole('link', { name: `سایت ${BRAND.name}` })).toHaveAttribute('href', '/');
    const dark = screen.getByRole('switch', { name: 'حالت تیره' });
    expect(dark).toHaveAttribute('aria-checked', 'false');
    await userEvent.click(dark);
    expect(useTheme.getState().theme).toBe('dark');
    expect(dark).toHaveAttribute('aria-checked', 'true');
  });
});
