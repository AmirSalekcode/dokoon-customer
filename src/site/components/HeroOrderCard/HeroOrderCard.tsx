import { useId } from 'react';
import { Icon } from '@/components/primitives/Icon';
import { CtaButton } from '../CtaButton/CtaButton';
import s from './HeroOrderCard.module.css';

export interface HeroOrderCardProps {
  eyebrow: string;
  title: string;
  text: string;
  cityLabel: string;
  cities: { id: string; name: string }[];
  cityId?: string;
  onCity: (id: string) => void;
  cta: { label: string; href: string };
  note?: string;
}

const HOME = 'M3 12l9-8 9 8M5 10v10h14V10';

/** Hero card: order from this site, starting with the city. */
export function HeroOrderCard(p: HeroOrderCardProps) {
  const labelId = useId();
  return (
    <div className={s.card}>
      <div className={s.head}>
        <span className={s.icon}>
          <Icon d={HOME} size={26} />
        </span>
        <div>
          <small>{p.eyebrow}</small>
          <h2 className={s.title}>{p.title}</h2>
        </div>
      </div>
      <p className={s.text}>{p.text}</p>
      {p.cities.length > 0 ? (
        <>
          <div id={labelId} className={s.label}>
            {p.cityLabel}
          </div>
          <div className={s.cities} role="group" aria-labelledby={labelId}>
            {p.cities.map((city) => (
              <button
                key={city.id}
                type="button"
                className={s.city}
                aria-pressed={city.id === p.cityId}
                onClick={() => p.onCity(city.id)}
              >
                {city.name}
              </button>
            ))}
          </div>
        </>
      ) : null}
      <CtaButton href={p.cta.href} tone="white" size="lg">
        {p.cta.label}
      </CtaButton>
      {p.note ? <div className={s.note}>{p.note}</div> : null}
    </div>
  );
}
