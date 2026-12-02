import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PanelHeader } from './PanelHeader';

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
    expect(screen.getByRole('img', { name: 'دکون' })).toBeInTheDocument();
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
