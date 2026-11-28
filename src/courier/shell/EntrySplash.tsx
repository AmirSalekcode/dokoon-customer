import { useEffect, useState } from 'react';
import { ScooterCourier } from './ScooterCourier';
import s from './EntrySplash.module.css';

/**
 * Total length of the entry animation (owner request 2026-11-28, reference video of the same day): a white
 * screen; a shaded, 3D-style orange courier scooter rides in from the right onto a soft halo, the name
 * «دکون پیک» and a short line appear under it, then the scooter rides out to the left and the app shows.
 * ~2.2 s: long enough to read the name, short enough not to feel like waiting; the app boots underneath
 * meanwhile (the splash never delays `GET /c/me`).
 * Must match `--splash-dur` in design-tokens/dokoon-courier-tokens.css.
 */
export const SPLASH_MS = 2200;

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
      <div className={s.stage}>
        <span className={s.halo} />
        <span className={s.shadow} />
        <div className={s.rider}>
          <span className={s.lines} />
          <ScooterCourier className={s.bike} wheelClass={s.wheel} />
        </div>
      </div>
      <p className={s.word}>
        دکون <span className={s.accent}>پیک</span>
        <span className={s.dot}>.</span>
      </p>
      <p className={s.tag}>سفارش بگیر، برسان، درآمد ببین</p>
    </div>
  );
}
