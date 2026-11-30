import type { ReactNode } from 'react';
import { useStagger } from './stagger';

export interface RevealProps {
  children: ReactNode;
  /** Position of this block (0 = first, top) among `count` blocks entering together. */
  index: number;
  count: number;
}

/** One block of a staggered entrance (`rise` keyframes from the shared global styles). */
export function Reveal({ children, index, count }: RevealProps) {
  const style = useStagger(count);
  return (
    <div data-reveal style={style(index)}>
      {children}
    </div>
  );
}
