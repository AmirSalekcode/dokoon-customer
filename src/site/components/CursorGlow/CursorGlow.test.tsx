import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeMedia } from '@/site/test/fakeMedia';
import { CursorGlow } from './CursorGlow';

const FINE = '(hover: hover) and (pointer: fine)';
const REDUCE = '(prefers-reduced-motion: reduce)';

// KAN-130: only for a precise mouse pointer, never on touch or under reduced motion.
describe('CursorGlow', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is a decorative layer on a mouse device', () => {
    fakeMedia({ [FINE]: true });
    const { container } = render(<CursorGlow />);
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });

  it('renders nothing on touch', () => {
    fakeMedia({});
    expect(render(<CursorGlow />).container).toBeEmptyDOMElement();
  });

  it('renders nothing under reduced motion', () => {
    fakeMedia({ [FINE]: true, [REDUCE]: true });
    expect(render(<CursorGlow />).container).toBeEmptyDOMElement();
  });
});
