import { Art } from '@/components/primitives/Art';
import { formatNumber } from '@/lib/format';
import s from './StepCard.module.css';

export interface StepCardProps {
  step: number;
  art: string;
  title: string;
  text: string;
}

/** One numbered step of "how it works". */
export function StepCard({ step, art, title, text }: StepCardProps) {
  return (
    <div className={s.card}>
      <span className={s.number}>{formatNumber(step)}</span>
      <Art src={art} className={s.art} />
      <h3 className={s.title}>{title}</h3>
      <p className={s.text}>{text}</p>
    </div>
  );
}
