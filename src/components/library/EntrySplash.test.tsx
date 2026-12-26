import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EntrySplash, SPLASH_MS, type SplashMotion } from './EntrySplash';
import { BRAND } from '@/brand';

const reduce = (on: boolean) =>
  vi.stubGlobal(
    'matchMedia',
    vi.fn((q: string) => ({
      matches: on && q.includes('reduce'),
      media: q,
      addEventListener() {},
      removeEventListener() {},
    })),
  );

const splash = (motion: SplashMotion = 'ride', accent?: string) => (
  <EntrySplash
    character={<svg data-testid="character" />}
    name={BRAND.name}
    accent={accent}
    tagline="یک خط کوتاه"
    motion={motion}
  />
);

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('<EntrySplash /> (entry animation of every app)', () => {
  it('plays once on launch, then leaves; short enough not to bore (≤ 2.5 s)', () => {
    vi.useFakeTimers();
    reduce(false);
    render(splash());
    const el = screen.getByTestId('entry-splash');
    // Decorative only: hidden from screen readers and never blocks a tap.
    expect(el).toHaveAttribute('aria-hidden', 'true');
    expect(SPLASH_MS.standard).toBeGreaterThanOrEqual(1500);
    expect(SPLASH_MS.standard).toBeLessThanOrEqual(2500);
    act(() => vi.advanceTimersByTime(SPLASH_MS.standard - 1));
    expect(screen.queryByTestId('entry-splash')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByTestId('entry-splash')).not.toBeInTheDocument();
  });

  it('shows the given character, name, accent and line; speed lines only for a ride', () => {
    reduce(false);
    const { container, rerender } = render(splash('ride', 'پیک'));
    expect(screen.getByTestId('character')).toBeInTheDocument();
    expect(screen.getByTestId('entry-splash')).toHaveTextContent(`${BRAND.name} پیک.`);
    expect(screen.getByTestId('entry-splash')).toHaveTextContent('یک خط کوتاه');
    expect(screen.getByTestId('entry-splash')).toHaveAttribute('data-motion', 'ride');
    expect(container.querySelector('[class*=lines]')).not.toBeNull();
    rerender(splash('hop'));
    expect(screen.getByTestId('entry-splash')).toHaveAttribute('data-motion', 'hop');
    expect(container.querySelector('[class*=lines]')).toBeNull();
  });

  it('the short run (customer and restaurant apps) leaves after 1.6 s', () => {
    vi.useFakeTimers();
    reduce(false);
    render(<EntrySplash character={<svg />} name={BRAND.name} tagline="x" motion="hop" duration="short" />);
    expect(screen.getByTestId('entry-splash')).toHaveAttribute('data-duration', 'short');
    act(() => vi.advanceTimersByTime(SPLASH_MS.short));
    expect(screen.queryByTestId('entry-splash')).not.toBeInTheDocument();
  });

  it('is skipped entirely under prefers-reduced-motion', () => {
    reduce(true);
    render(splash());
    expect(screen.queryByTestId('entry-splash')).not.toBeInTheDocument();
  });
});
