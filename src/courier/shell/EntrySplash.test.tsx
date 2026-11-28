import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EntrySplash, SPLASH_MS } from './EntrySplash';

const reduce = (on: boolean) =>
  vi.stubGlobal(
    'matchMedia',
    vi.fn((q: string) => ({ matches: on && q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} })),
  );

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('<EntrySplash /> (courier entry animation)', () => {
  it('plays once on launch, then leaves; short enough not to bore (≤ 1.5 s)', () => {
    vi.useFakeTimers();
    reduce(false);
    render(<EntrySplash />);
    const splash = screen.getByTestId('entry-splash');
    // Decorative only: hidden from screen readers and never blocks a tap.
    expect(splash).toHaveAttribute('aria-hidden', 'true');
    expect(SPLASH_MS).toBeGreaterThanOrEqual(1000);
    expect(SPLASH_MS).toBeLessThanOrEqual(1500);
    act(() => vi.advanceTimersByTime(SPLASH_MS - 1));
    expect(screen.queryByTestId('entry-splash')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByTestId('entry-splash')).not.toBeInTheDocument();
  });

  it('is skipped entirely under prefers-reduced-motion', () => {
    reduce(true);
    render(<EntrySplash />);
    expect(screen.queryByTestId('entry-splash')).not.toBeInTheDocument();
  });
});
