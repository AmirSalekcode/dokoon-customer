import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ScrollProgress } from './ScrollProgress';

// KAN-130: a decorative bar that grows with the page scroll; KAN-182: the round «back to top» button.
const root = document.documentElement;
const scrollTo = (top: number) =>
  act(() => {
    root.scrollTop = top;
    window.dispatchEvent(new Event('scroll'));
  });

beforeEach(() => {
  Object.defineProperty(root, 'scrollHeight', { configurable: true, value: 1000 });
  Object.defineProperty(root, 'clientHeight', { configurable: true, value: 200 });
});
afterEach(() => {
  cleanup();
  root.scrollTop = 0;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('ScrollProgress', () => {
  it('follows the scroll position', () => {
    const { container } = render(<ScrollProgress />);
    const bar = container.firstElementChild as HTMLElement;
    expect(bar).toHaveAttribute('aria-hidden', 'true');
    expect(bar.style.transform).toBe('scaleX(0)');
    scrollTo(400);
    expect(bar.style.transform).toBe('scaleX(0.5)');
  });

  it('shows the back-to-top button only after 8% of the page', () => {
    const { container } = render(<ScrollProgress />);
    const button = container.querySelector('button') as HTMLButtonElement;
    expect(screen.queryByRole('button')).toBeNull();
    expect(button).not.toHaveAttribute('data-on');
    expect(button).toHaveAttribute('tabindex', '-1');
    expect(button).toHaveAttribute('aria-hidden', 'true');
    scrollTo(80);
    expect(button).toHaveAttribute('data-on');
    expect(button).not.toHaveAttribute('aria-hidden');
    expect(button).not.toHaveAttribute('tabindex');
    expect(screen.getByRole('button', { name: 'رفتن به بالای صفحه' })).toBe(button);
  });

  it('draws the ring for the scrolled part', () => {
    const { container } = render(<ScrollProgress />);
    scrollTo(400);
    const ring = container.querySelector('[data-ring]') as SVGCircleElement;
    const length = Number(ring.getAttribute('stroke-dasharray'));
    expect(Number(ring.getAttribute('stroke-dashoffset'))).toBeCloseTo(length / 2);
  });

  it('scrolls to the top and moves focus to the page content', async () => {
    const main = document.createElement('main');
    main.id = 'site-main';
    main.tabIndex = -1;
    document.body.append(main);
    const to = vi.fn();
    vi.stubGlobal('scrollTo', to);
    render(<ScrollProgress />);
    scrollTo(400);
    await userEvent.click(screen.getByRole('button', { name: 'رفتن به بالای صفحه' }));
    expect(to).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    expect(main).toHaveFocus();
    main.remove();
  });
});
