import { useEffect, useRef, useState } from 'react';
import { Icon, type IconName } from '@/components/primitives/Icon';
import { formatNumber } from '@/lib/format';
import { useReducedMotion } from '../../motion/useMediaQuery';
import s from './StatsStrip.module.css';

export interface Stat {
  value: number;
  label: string;
  /** Short mark after the number, e.g. «+» or «٪». */
  suffix?: string;
  /** Line icon path data (24×24); without it the strip picks one by position. */
  icon?: string;
}

export interface StatsStripProps {
  stats: Stat[];
  /** Accessible name of the list. */
  label: string;
}

/** Icons used when a figure brings none, by position. */
const FALLBACK: IconName[] = ['pin', 'bag', 'clock', 'phone'];
const COUNT_MS = 1400;

/** The number counts from zero when it first comes into view; still under reduced motion or without IO. */
function CountUp({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();
  const animate = !reduced && typeof IntersectionObserver !== 'undefined';
  const [shown, setShown] = useState(() => (animate ? 0 : value));
  useEffect(() => {
    const el = ref.current;
    if (!animate || !el) return;
    let raf = 0;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        io.disconnect();
        const start = performance.now();
        const tick = (now: number) => {
          const k = Math.min(1, (now - start) / COUNT_MS);
          setShown(Math.round(value * (1 - (1 - k) ** 3)));
          if (k < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [animate, value]);
  return <span ref={ref}>{formatNumber(animate ? shown : value)}</span>;
}

/**
 * Dark band of headline figures (design v2, KAN-194): an icon in a circle under an orange arc, the number
 * counting up, the label. Nothing is rendered without figures.
 */
export function StatsStrip({ stats, label }: StatsStripProps) {
  if (stats.length === 0) return null;
  return (
    <ul className={s.strip} aria-label={label}>
      {stats.map((stat, i) => (
        <li key={stat.label} className={s.cell}>
          <span className={s.icon} data-stat-icon="">
            <svg className={s.arc} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
              <path d="M6 32a26 26 0 0 1 52 0" />
            </svg>
            {stat.icon ? (
              <Icon d={stat.icon} size={24} />
            ) : (
              <Icon name={FALLBACK[i % FALLBACK.length]} size={24} />
            )}
          </span>
          <span className={s.value} aria-hidden="true">
            <CountUp value={stat.value} />
            {stat.suffix}
          </span>
          <span className={s.label} aria-hidden="true">
            {stat.label}
          </span>
          <span className="visually-hidden">
            {formatNumber(stat.value)}
            {stat.suffix} {stat.label}
          </span>
        </li>
      ))}
    </ul>
  );
}
