import { Art } from '@/components/primitives/Art';
import { CtaButton } from '../CtaButton/CtaButton';
import s from './PartnerCard.module.css';

export interface PartnerCardProps {
  art: string;
  title: string;
  points: string[];
  cta: { label: string; href: string };
}

/** Cooperation invitation (restaurant owners, couriers). */
export function PartnerCard({ art, title, points, cta }: PartnerCardProps) {
  return (
    <div className={s.card}>
      <Art src={art} className={s.art} />
      <h3 className={s.title}>{title}</h3>
      <ul className={s.points}>
        {points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
      <div className={s.cta}>
        <CtaButton href={cta.href}>{cta.label}</CtaButton>
      </div>
    </div>
  );
}
