import { useEffect, useState, type ReactNode } from 'react';
import s from './EntrySplash.module.css';

/**
 * Entry animation of every Dokoon app (owner requests 2026-11-28, D-145/D-148): a white screen; the app's 3D-style
 * character comes in from the right onto a soft halo, the app name and a short line rise in, then it leaves
 * to the left and the app shows. ~2.2 s (or 1.6 s, `short`): long enough to read the name, short enough not
 * to feel like waiting.
 * The app boots underneath meanwhile — the splash never delays a request or a screen.
 * Must match `--splash-dur` / `--splash-dur-short` in design-tokens/dokoon-tokens.css.
 */
export const SPLASH_MS = { standard: 2200, short: 1600 } as const;

/**
 * `short` (1.6 s) is for the customer, restaurant and courier apps: their first page (home / login) keeps the
 * Lighthouse budget (≥ 90) only with the shorter run (D-148, D-268). Same timeline, scaled.
 */
export type SplashDuration = keyof typeof SPLASH_MS;

/** How the character travels: a scooter rides (with speed lines), a mascot hops, a person walks. */
export type SplashMotion = 'ride' | 'hop' | 'walk';

export interface EntrySplashProps {
  /** The app's character (an SVG component with its own inner motion: wheels, blinking, waving…). */
  character: ReactNode;
  /** App name in the text color, e.g. «دکون». */
  name: string;
  /** Second part of the name in the brand color, e.g. «پیک» (optional). */
  accent?: string;
  /** One short line under the name. */
  tagline: string;
  motion: SplashMotion;
  /** Default `standard` (2.2 s). */
  duration?: SplashDuration;
  /** When given, a click on the splash ends it (public site); by default clicks pass through. */
  onSkip?: () => void;
}

const reducedMotion = () => {
  try {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  } catch {
    return false;
  }
};

/** Plays once per app launch; decorative (aria-hidden, no pointer events); skipped under reduced motion. */
export function EntrySplash({
  character,
  name,
  accent,
  tagline,
  motion,
  duration = 'standard',
  onSkip,
}: EntrySplashProps) {
  const [show, setShow] = useState(() => !reducedMotion());
  useEffect(() => {
    if (!show) return;
    const t = setTimeout(() => setShow(false), SPLASH_MS[duration]);
    return () => clearTimeout(t);
  }, [show, duration]);
  if (!show) return null;
  return (
    <div
      className={s.splash}
      aria-hidden="true"
      data-testid="entry-splash"
      data-motion={motion}
      data-duration={duration}
      data-skippable={onSkip ? true : undefined}
      onClick={
        onSkip &&
        (() => {
          setShow(false);
          onSkip();
        })
      }
    >
      <div className={s.stage}>
        <span className={s.halo} />
        <span className={`${s.shadow} ${s[motion]}`} />
        <div className={`${s.mover} ${s[motion]}`}>
          {motion === 'ride' ? <span className={s.lines} /> : null}
          {character}
        </div>
      </div>
      <p className={s.word}>
        {name}
        {accent ? <span className={s.accent}> {accent}</span> : null}
        <span className={s.accent}>.</span>
      </p>
      <p className={s.tag}>{tagline}</p>
    </div>
  );
}
