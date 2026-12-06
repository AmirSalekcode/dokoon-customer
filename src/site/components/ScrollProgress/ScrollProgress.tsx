import { useEffect, useRef, useState } from 'react';
import s from './ScrollProgress.module.css';

/** Ring of the back-to-top button (design: r=26 in a 60px button). */
const R = 26;
const LENGTH = 2 * Math.PI * R;
/** The button shows after this share of the page (design). */
const SHOW_AFTER = 0.08;

const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Decorative bar at the top of the page showing how far it is scrolled (KAN-130), and the round «back to top»
 * button with the same progress as a ring (KAN-182, prototype-site/ScrollProgress.dc.html). The bar stays
 * hidden from assistive tech; the hidden button is out of the tab order too.
 */
export function ScrollProgress() {
  const bar = useRef<HTMLDivElement>(null);
  const ring = useRef<SVGCircleElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const update = () => {
      const root = document.documentElement;
      const max = root.scrollHeight - root.clientHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, root.scrollTop / max)) : 0;
      if (bar.current) bar.current.style.transform = `scaleX(${p})`;
      ring.current?.setAttribute('stroke-dashoffset', String(LENGTH * (1 - p)));
      setOn(p > SHOW_AFTER);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  const toTop = () => {
    window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
    // The button hides at the top, so focus goes to the page content instead of being lost.
    document.getElementById('site-main')?.focus({ preventScroll: true });
  };

  return (
    <>
      <div ref={bar} className={s.bar} aria-hidden="true" />
      <button
        type="button"
        className={s.top}
        aria-label="رفتن به بالای صفحه"
        data-on={on || undefined}
        aria-hidden={on ? undefined : true}
        tabIndex={on ? undefined : -1}
        onClick={toTop}
      >
        <svg className={s.ring} viewBox="0 0 60 60" aria-hidden="true" focusable="false">
          <circle className={s.track} cx="30" cy="30" r={R} />
          <circle
            ref={ring}
            data-ring=""
            className={s.progress}
            cx="30"
            cy="30"
            r={R}
            strokeDasharray={LENGTH}
            strokeDashoffset={LENGTH}
          />
        </svg>
        <svg className={s.arrow} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M12 19V5M5 12l7-7 7 7" />
        </svg>
      </button>
    </>
  );
}
