import { Art } from '@/components/primitives/Art';
import { Icon } from '@/components/primitives/Icon';
import s from './FeatureCard.module.css';

export interface FeatureCardProps {
  /** Line icon path data (24×24). */
  icon: string;
  title: string;
  text: string;
  /** Decorative illustration in the corner. */
  art?: string;
  tone?: 'plain' | 'orange' | 'dark' | 'soft';
}

/** One feature of the product. */
export function FeatureCard({ icon, title, text, art, tone = 'plain' }: FeatureCardProps) {
  return (
    <div className={s.card} data-tone={tone}>
      <span className={s.icon}>
        <Icon d={icon} size={32} />
      </span>
      <h3 className={s.title}>{title}</h3>
      <p className={s.text}>{text}</p>
      {art ? <Art src={art} className={s.art} /> : null}
    </div>
  );
}
