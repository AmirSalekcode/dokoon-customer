import { EmptyState } from '@/components/library/EmptyState';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { RestCard } from '../../components/RestCard/RestCard';
import { HOME } from '../../content/home';
import { useHomeSections } from '../../lib/publicData';
import { go } from '../../router/router';
import { buildPath } from '../../router/routes';
import s from './Suggested.module.css';

const SHOWN = 4;

/**
 * A few open restaurants of the city; the section's own loading, empty and error states. Design v2
 * (KAN-195): the same image-led cards as the restaurant list.
 */
export function Suggested({ cityId }: { cityId?: string }) {
  const home = useHomeSections(cityId);
  if (home.status === 'loading') return <LoadingState variant="list" rows={2} />;
  if (home.status === 'error') return <ErrorState onRetry={home.reload} />;

  const open = (home.data.sections?.[0]?.restaurants ?? []).filter((r) => r.open !== false).slice(0, SHOWN);
  if (!open.length) {
    return <EmptyState level={3} title={HOME.restaurants.emptyTitle} text={HOME.restaurants.emptyText} />;
  }
  return (
    <ul className={s.grid} aria-label={HOME.restaurants.title}>
      {open.map((r, i) => (
        <li key={r.id}>
          <RestCard
            r={r}
            index={i}
            onOpen={() => go('restaurant', { id: r.id! })}
            href={buildPath('restaurant', { id: r.id! })}
          />
        </li>
      ))}
    </ul>
  );
}
