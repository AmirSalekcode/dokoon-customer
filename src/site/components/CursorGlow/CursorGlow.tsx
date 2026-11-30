import { useEffect, useRef } from 'react';
import { useMediaQuery, useReducedMotion } from '@/site/motion/useMediaQuery';
import s from './CursorGlow.module.css';

function Glow() {
  const glow = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const move = (e: MouseEvent) => {
      const el = glow.current;
      if (!el) return;
      el.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
      el.style.opacity = '1';
    };
    window.addEventListener('mousemove', move, { passive: true });
    return () => window.removeEventListener('mousemove', move);
  }, []);
  return <div ref={glow} className={s.glow} data-cursor-glow aria-hidden="true" />;
}

/** Soft light following a mouse pointer. Not rendered on touch or under reduced motion (KAN-130). */
export function CursorGlow() {
  const fine = useMediaQuery('(hover: hover) and (pointer: fine)');
  const reduced = useReducedMotion();
  return fine && !reduced ? <Glow /> : null;
}
