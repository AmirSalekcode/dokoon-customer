import { useEffect, useState } from 'react';
import s from './EntrySplash.module.css';

/**
 * Total length of the entry animation (owner request 2026-11-28): white screen, an orange courier on a
 * motorbike rides in, pauses for a beat in the middle and rides out. Kept to ~1.3 s so it never feels like
 * waiting; the app boots underneath meanwhile (the splash never delays `GET /c/me`).
 * Must match `--splash-dur` in design-tokens/dokoon-courier-tokens.css.
 */
export const SPLASH_MS = 1300;

const reducedMotion = () => {
  try {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  } catch {
    return false;
  }
};

/** Courier entry animation: plays once per app launch; decorative (aria-hidden, no pointer events). */
export function EntrySplash() {
  const [show, setShow] = useState(() => !reducedMotion());
  useEffect(() => {
    if (!show) return;
    const t = setTimeout(() => setShow(false), SPLASH_MS);
    return () => clearTimeout(t);
  }, [show]);
  if (!show) return null;
  return (
    <div className={s.splash} aria-hidden="true" data-testid="entry-splash">
      <div className={s.road}>
        <div className={s.rider}>
          <span className={s.lines} />
          <MotorbikeCourier className={s.bike} />
        </div>
      </div>
      <p className={s.word}>دکون پیک</p>
    </div>
  );
}

/** A courier on a motorbike with a delivery box, facing the way it rides (right → left, as Persian reads). */
function MotorbikeCourier({ className }: { className: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 140 90"
      fill="currentColor"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* Delivery box behind the rider, with a light stripe. */}
      <rect x="92" y="12" width="36" height="32" rx="6" stroke="none" />
      <path d="M100 28 H120" stroke="var(--splash-bg)" strokeWidth="4" fill="none" />
      {/* Rider: helmet with visor, torso, arm to the handlebar, bent leg on the floorboard. */}
      <circle cx="68" cy="14" r="10" stroke="none" />
      <path d="M60 13 H69" stroke="var(--splash-bg)" strokeWidth="3.5" fill="none" />
      <path d="M71 25 L80 46" strokeWidth="11" fill="none" />
      <path d="M73 30 L50 32" strokeWidth="6" fill="none" />
      <path d="M80 46 L62 48 L58 60" strokeWidth="8" fill="none" />
      {/* Scooter: rear body and seat, floorboard, leg shield, steering column, handlebar, headlight. */}
      <path d="M66 50 H112 Q126 50 126 62 V66 H60 Z" stroke="none" />
      <rect x="40" y="60" width="44" height="8" rx="4" stroke="none" />
      <path d="M46 30 L58 60 H44 L36 40 Z" stroke="none" />
      <path d="M30 76 L44 28" strokeWidth="7" fill="none" />
      <path d="M40 26 H54" strokeWidth="6" fill="none" />
      <circle cx="38" cy="36" r="4" stroke="none" />
      {/* Wheels: thick tyres and a hub with a notch, so the spin shows. */}
      <g className={s.wheel}>
        <circle cx="30" cy="74" r="13" strokeWidth="7" fill="none" />
        <circle cx="30" cy="74" r="5" stroke="none" />
        <path d="M30 66 V69" stroke="var(--splash-bg)" strokeWidth="2.5" fill="none" />
      </g>
      <g className={s.wheel}>
        <circle cx="110" cy="74" r="13" strokeWidth="7" fill="none" />
        <circle cx="110" cy="74" r="5" stroke="none" />
        <path d="M110 66 V69" stroke="var(--splash-bg)" strokeWidth="2.5" fill="none" />
      </g>
    </svg>
  );
}
