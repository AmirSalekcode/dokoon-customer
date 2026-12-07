import { render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeMedia } from '@/site/test/fakeMedia';
import { Reveal } from './Reveal';
import { REVEAL_MS, STAGGER_BUDGET_MS, staggerDelay, useStagger } from './stagger';

// KAN-130: staggered top-to-bottom entrance, the whole run under 1 s; none under reduced motion.
describe('staggerDelay', () => {
  it.each([1, 5, 20, 200])('keeps the whole entrance of %i items within the budget', (count) => {
    const delays = Array.from({ length: count }, (_, i) => staggerDelay(i, count));
    expect(delays[0]).toBe(0);
    expect(delays).toEqual([...delays].sort((a, b) => a - b));
    expect(Math.max(...delays) + REVEAL_MS).toBeLessThanOrEqual(STAGGER_BUDGET_MS);
    expect(STAGGER_BUDGET_MS).toBeLessThanOrEqual(1000);
  });
});

describe('useStagger / Reveal', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('gives each item a later delay', () => {
    fakeMedia({});
    const { result } = renderHook(() => useStagger(3));
    expect(result.current(1)?.animation).toContain('rise');
    expect(result.current(2)?.animation).not.toBe(result.current(1)?.animation);
  });

  // KAN-192: fill-mode `both` left `transform` on the page wrapper after the entrance, which made it the
  // containing block of every fixed overlay inside (the food sheet grew taller than the window).
  it('leaves no transform behind once the entrance has run', () => {
    fakeMedia({});
    const { result } = renderHook(() => useStagger(3));
    expect(result.current(0)?.animation).toMatch(/ backwards$/);
    expect(result.current(0)?.animation).not.toContain('both');
    expect(result.current(0)?.animation).not.toContain('forwards');
  });

  it('animates its content', () => {
    fakeMedia({});
    render(
      <Reveal index={1} count={3}>
        متن
      </Reveal>,
    );
    expect(screen.getByText('متن').style.animation).toContain('rise');
  });

  it('has no animation and no delay under reduced motion', () => {
    fakeMedia({ '(prefers-reduced-motion: reduce)': true });
    render(
      <Reveal index={1} count={3}>
        متن
      </Reveal>,
    );
    expect(screen.getByText('متن').getAttribute('style')).toBeNull();
  });
});
