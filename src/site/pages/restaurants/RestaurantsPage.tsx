import { Button } from '@/components/base/Button';
import { CategoryItem } from '@/components/library/CategoryItem';
import { RestaurantCard } from '@/components/library/RestaurantCard';
import { DEFAULT_FILTERS, activeCount } from '@/features/discovery/filters';
import { toRestaurantCardVM } from '@/features/viewmodels';
import { toFaDigits } from '@/lib/format';
import { AsyncView } from '../../components/AsyncView/AsyncView';
import { CardGrid } from '../../components/CardGrid/CardGrid';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { useSiteCity } from '../../lib/city';
import { useHomeSections } from '../../lib/publicData';
import { useOverlay } from '../../overlay/useOverlay';
import { go, replace, useRouter } from '../../router/router';
import { buildPath } from '../../router/routes';
import { FilterPanel } from './FilterPanel';
import { parseListQuery, serializeListQuery, type ListState } from './filterQuery';
import s from './RestaurantsPage.module.css';
import { useSiteRestaurantList } from './useSiteRestaurantList';

/**
 * `/restaurants` (KAN-146): categories, the customer app's filters and sort, all kept in the URL so a
 * reload, a shared link and browser back show the same list. Paged GET /restaurants.
 */
export default function RestaurantsPage() {
  const query = useRouter((st) => st.match?.query);
  const state = parseListQuery(query);
  const { overlay, open, close } = useOverlay();
  const cityId = useSiteCity((st) => st.cityId);
  const home = useHomeSections(cityId);
  const list = useSiteRestaurantList(state.category, state.filters);
  const filterCount = activeCount(state.filters);
  const cats = home.status === 'success' ? (home.data.categories ?? []) : [];

  const update = (next: ListState) => replace('restaurants', {}, serializeListQuery(next));
  const reset = () => update({ category: 'all', filters: DEFAULT_FILTERS });

  return (
    <PageContainer>
      <div className={s.page}>
        <div className={s.head}>
          <h1 className={s.title}>رستوران‌ها</h1>
          <Button variant="secondary" onClick={() => open('filter')}>
            فیلتر و مرتب‌سازی{filterCount ? ` (${toFaDigits(filterCount)})` : ''}
          </Button>
        </div>
        {cats.length > 0 ? (
          <nav className={s.cats} aria-label="دسته‌بندی‌ها">
            {cats.map((c) => (
              <CategoryItem
                key={c.id}
                title={c.title ?? ''}
                art={c.imageUrl}
                selected={state.category === c.id}
                onPick={() => update({ ...state, category: state.category === c.id ? 'all' : c.id! })}
              />
            ))}
          </nav>
        ) : null}

        <AsyncView
          state={list.first}
          isEmpty={() => list.items.length === 0}
          empty={{
            title: 'رستورانی پیدا نشد',
            text: 'فیلترها یا دسته‌بندی را تغییر دهید.',
            action:
              filterCount > 0 || state.category !== 'all' ? (
                <Button variant="secondary" onClick={reset}>
                  حذف فیلترها
                </Button>
              ) : undefined,
          }}
        >
          {() => (
            <>
              <h2 className="visually-hidden">لیست رستوران‌ها</h2>
              <CardGrid label="لیست رستوران‌ها">
                {list.items.map((r) => (
                  <RestaurantCard
                    key={r.id}
                    r={toRestaurantCardVM(r)}
                    onOpen={() => go('restaurant', { id: r.id! })}
                    href={buildPath('restaurant', { id: r.id! })}
                  />
                ))}
              </CardGrid>
              {list.hasMore ? (
                <div className={s.more}>
                  {list.moreFailed ? <p role="alert">بارگذاری ادامه‌ی لیست ناموفق بود.</p> : null}
                  <Button variant="secondary" loading={list.loadingMore} onClick={list.loadMore}>
                    نمایش رستوران‌های بیشتر
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </AsyncView>
      </div>
      {overlay?.kind === 'filter' ? (
        <FilterPanel
          category={state.category}
          applied={state.filters}
          onApply={(filters) => update({ ...state, filters })}
          onClose={close}
        />
      ) : null}
    </PageContainer>
  );
}
