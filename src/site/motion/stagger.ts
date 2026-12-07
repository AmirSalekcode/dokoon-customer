import { useCallback, type CSSProperties } from 'react';
import { useReducedMotion } from './useMediaQuery';

/** The whole entrance (last delay + its animation) always fits in this. */
export const STAGGER_BUDGET_MS = 900;
export const REVEAL_MS = 500;
const MAX_STEP_MS = 80;

/** Delay of item `index` of `count`: 80 ms apart, closer when there are many items. */
export function staggerDelay(index: number, count: number): number {
  const step = Math.min(MAX_STEP_MS, (STAGGER_BUDGET_MS - REVEAL_MS) / Math.max(1, count - 1));
  return Math.floor(step * Math.min(index, count - 1));
}

/** Styles for a top-to-bottom entrance of `count` items; nothing at all under reduced motion. */
export function useStagger(count: number): (index: number) => CSSProperties | undefined {
  const reduced = useReducedMotion();
  return useCallback(
    (index) =>
      reduced
        ? undefined
        : { animation: `rise ${REVEAL_MS}ms var(--site-ease) ${staggerDelay(index, count)}ms backwards` },
    [count, reduced],
  );
}
