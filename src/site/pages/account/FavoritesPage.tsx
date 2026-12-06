import { useState } from 'react';
import { unwrap } from '@/api/useApi';
import { Button } from '@/components/base/Button';
import { RestaurantCard } from '@/components/library/RestaurantCard';
import { Icon } from '@/components/primitives/Icon';
import { toRestaurantCardVM } from '@/features/viewmodels';
import { toast } from '@/ui/toast';
import { siteApi } from '../../auth/session';
import { AsyncView } from '../../components/AsyncView/AsyncView';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { useSiteQuery } from '../../lib/useSiteQuery';
import { go } from '../../router/router';
import { buildPath } from '../../router/routes';
import s from './account.module.css';

/**
 * `/account/favorites` (KAN-158, D-155): favourite **restaurants** only (`/favorites/restaurants`);
 * favourite foods are out of scope.
 */
export default function FavoritesPage() {
  const data = useSiteQuery(() => unwrap(siteApi().GET('/favorites/restaurants')), []);
  const [removed, setRemoved] = useState<string[]>([]);

  const remove = async (id: string) => {
    setRemoved((r) => [...r, id]);
    try {
      const { error } = await siteApi().DELETE('/favorites/restaurants/{id}', { params: { path: { id } } });
      if (error !== undefined) throw error;
    } catch {
      setRemoved((r) => r.filter((x) => x !== id));
      toast('حذف انجام نشد. دوباره تلاش کنید.', 'error');
    }
  };

  return (
    <PageContainer className={s.page}>
      <h1 className={s.title}>علاقه‌مندی‌ها</h1>
      <AsyncView
        state={data}
        isEmpty={(d) => d.filter((r) => !removed.includes(r.id ?? '')).length === 0}
        empty={{
          art: 'dk-mix',
          title: 'هنوز رستورانی را نشان نکرده‌اید',
          text: 'در صفحه‌ی هر رستوران با قلب آن را به این فهرست اضافه کنید.',
          action: <Button onClick={() => go('restaurants')}>رفتن به رستوران‌ها</Button>,
        }}
      >
        {(list) => (
          <>
            {/* RestaurantCard titles are h3. */}
            <h2 className="visually-hidden">رستوران‌های محبوب</h2>
            <ul className={s.grid} aria-label="رستوران‌های محبوب">
              {list
                .filter((r) => !removed.includes(r.id ?? ''))
                .map((r) => (
                  <li key={r.id} className={s.fav}>
                    <RestaurantCard
                      r={toRestaurantCardVM(r)}
                      onOpen={() => go('restaurant', { id: r.id! })}
                      href={buildPath('restaurant', { id: r.id! })}
                    />
                    <button
                      type="button"
                      className={s.unfav}
                      aria-label={`حذف ${r.name ?? ''} از علاقه‌مندی‌ها`}
                      onClick={() => void remove(r.id ?? '')}
                    >
                      <Icon name="trash" size={20} />
                    </button>
                  </li>
                ))}
            </ul>
          </>
        )}
      </AsyncView>
    </PageContainer>
  );
}
