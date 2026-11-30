import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '@/site/test/axe';
import { CookieBanner, SITE_CONSENT_KEY } from './CookieBanner';

const props = {
  title: 'درباره‌ی کوکی‌ها',
  text: 'دکون فقط از کوکی‌های ضروری استفاده می‌کند.',
  action: 'متوجه شدم',
  more: { label: 'توضیح بیشتر', href: '/privacy' },
};
const banner = () => screen.queryByRole('dialog', { name: props.title });

// KAN-132 / D-160: only essential cookies, one button, remembered.
describe('CookieBanner', () => {
  afterEach(() => vi.restoreAllMocks());

  it('informs with a single button and no opt-in choices', async () => {
    const { container } = render(<CookieBanner {...props} />);
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'توضیح بیشتر' })).toHaveAttribute('href', '/privacy');
    expect(await axeViolations(container)).toEqual([]);
  });

  it('closes and stays closed', () => {
    const first = render(<CookieBanner {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'متوجه شدم' }));
    expect(banner()).not.toBeInTheDocument();
    expect(localStorage.getItem(SITE_CONSENT_KEY)).toBe('1');
    first.unmount();
    render(<CookieBanner {...props} />);
    expect(banner()).not.toBeInTheDocument();
  });

  it('still works when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    render(<CookieBanner {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'متوجه شدم' }));
    expect(banner()).not.toBeInTheDocument();
  });
});
