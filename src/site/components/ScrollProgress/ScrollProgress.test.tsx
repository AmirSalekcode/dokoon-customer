import { act, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ScrollProgress } from './ScrollProgress';

// KAN-130: a decorative bar that grows with the page scroll.
describe('ScrollProgress', () => {
  it('follows the scroll position', () => {
    const root = document.documentElement;
    Object.defineProperty(root, 'scrollHeight', { configurable: true, value: 1000 });
    Object.defineProperty(root, 'clientHeight', { configurable: true, value: 200 });
    const { container } = render(<ScrollProgress />);
    const bar = container.firstElementChild as HTMLElement;
    expect(bar).toHaveAttribute('aria-hidden', 'true');
    expect(bar.style.transform).toBe('scaleX(0)');

    act(() => {
      root.scrollTop = 400;
      window.dispatchEvent(new Event('scroll'));
    });
    expect(bar.style.transform).toBe('scaleX(0.5)');
    root.scrollTop = 0;
  });
});
