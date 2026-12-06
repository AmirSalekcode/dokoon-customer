import { EmptyState } from '@/components/library/EmptyState';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { RestaurantCard } from '@/components/library/RestaurantCard';
import { toRestaurantCardVM } from '@/features/viewmodels';
import { CardGrid } from '../../components/CardGrid/CardGrid';
import { HOME } from '../../content/home';
import { useHomeSections } from '../../lib/publicData';
import { go } from '../../router/router';
import { buildPath } from '../../router/routes';

const SHOWN = 4;

/** A few open restaurants of the city; the section's own loading, empty and error states. */
export function Suggested({ cityId }: { cityId?: string }) {
  const home = useHomeSections(cityId);
  if (home.status === 'loading') return <LoadingState variant="list" rows={2} />;
  if (home.status === 'error') return <ErrorState onRetry={home.reload} />;

  const open = (home.data.sections?.[0]?.restaurants ?? []).filter((r) => r.open !== false).slice(0, SHOWN);
  if (!open.length) {
    return <EmptyState level={3} title={HOME.restaurants.emptyTitle} text={HOME.restaurants.emptyText} />;
  }
  return (
    <CardGrid label={HOME.restaurants.title}>
      {open.map((r) => (
        // No favourite button here: it needs a signed-in customer (KAN-158).
        <RestaurantCard
          key={r.id}
          r={toRestaurantCardVM(r)}
          onOpen={() => go('restaurant', { id: r.id! })}
          href={buildPath('restaurant', { id: r.id! })}
        />
      ))}
    </CardGrid>
  );
}
