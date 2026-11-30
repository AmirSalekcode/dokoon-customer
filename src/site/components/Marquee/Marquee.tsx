import { Art } from '@/components/primitives/Art';
import s from './Marquee.module.css';

export interface MarqueeProps {
  items: { art: string; label: string }[];
  /** Accessible name of the band. */
  label: string;
}

/** Endless band of popular dishes. The second copy only closes the loop and is hidden from readers. */
export function Marquee({ items, label }: MarqueeProps) {
  if (items.length === 0) return null;
  const list = (copy: boolean) => (
    <ul className={copy ? `${s.group} ${s.copy}` : s.group} aria-hidden={copy || undefined}>
      {items.map((item) => (
        <li key={item.label} className={s.item}>
          <Art src={item.art} className={s.art} />
          {item.label}
        </li>
      ))}
    </ul>
  );
  return (
    <section className={s.band} aria-label={label}>
      <div className={s.track}>
        {list(false)}
        {list(true)}
      </div>
    </section>
  );
}
