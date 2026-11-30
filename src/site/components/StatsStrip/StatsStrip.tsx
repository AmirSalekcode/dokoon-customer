import { Icon } from '@/components/primitives/Icon';
import { formatNumber } from '@/lib/format';
import s from './StatsStrip.module.css';

export interface Stat {
  value: number;
  label: string;
  /** Short mark after the number, e.g. «+» or «٪». */
  suffix?: string;
  /** Line icon path data (24×24). */
  icon?: string;
}

export interface StatsStripProps {
  stats: Stat[];
  /** Accessible name of the list. */
  label: string;
}

/** Dark band of headline figures. Nothing is rendered without figures. */
export function StatsStrip({ stats, label }: StatsStripProps) {
  if (stats.length === 0) return null;
  return (
    <ul className={s.strip} aria-label={label}>
      {stats.map((stat) => (
        <li key={stat.label} className={s.cell}>
          {stat.icon ? (
            <span className={s.icon}>
              <Icon d={stat.icon} size={24} />
            </span>
          ) : null}
          <span className={s.value}>
            {formatNumber(stat.value)}
            {stat.suffix}
          </span>
          <span className={s.label}>{stat.label}</span>
        </li>
      ))}
    </ul>
  );
}
