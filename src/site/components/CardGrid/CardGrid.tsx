import { Children, type ReactElement } from 'react';
import s from './CardGrid.module.css';

export interface CardGridProps {
  children: ReactElement[];
  /** Accessible name of the list. */
  label: string;
}

/**
 * Responsive grid for the shared cards (RestaurantCard…): two columns on a phone, more as the page
 * widens. Cards fill their column through `--card-w`, so the app components need no site variant.
 */
export function CardGrid({ children, label }: CardGridProps) {
  return (
    <ul className={s.grid} aria-label={label}>
      {Children.map(children, (child) => (
        <li className={s.cell}>{child}</li>
      ))}
    </ul>
  );
}
