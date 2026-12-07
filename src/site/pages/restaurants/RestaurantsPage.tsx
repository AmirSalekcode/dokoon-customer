import { useEffect, useState } from 'react';
import { Button } from '@/components/base/Button';
import { CategoryItem } from '@/components/library/CategoryItem';
import { RestaurantCard } from '@/components/library/RestaurantCard';
import { SearchBar } from '@/components/library/SearchBar';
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
import { parseListQuery, Q_MAX, serializeListQuery, type ListState } from './filterQuery';
import s from './RestaurantsPage.module.css';
import { useSiteRestaurantList } from './useSiteRestaurantList';

/** Typing waits this long before the URL (and the server query) follows. */
const TYPE_PAUSE_MS = 300;

/**
 * The design's search bar (KAN-185): the text follows the URL `q` (the header search lands here too) and is
 * written back after a pause, replacing the history entry.
 */
function ListSearch({
  q,
  filterCount,
  onSearch,
  onFilter,
}: {
  q: string;
  filterCount: number;
  onSearch: (q: string) => void;
  onFilter: () => void;
}) {
  const [text, setText] = useState(q);
  // A new URL `q` (header search, back) replaces the typed text; adjusted during render, not in an effect.
  const [seenQ, setSeenQ] = useState(q);
  if (seenQ !== q) {
    setSeenQ(q);
    setText(q);
  }
  useEffect(() => {
    const next = text.trim().slice(0, Q_MAX);
    if (next === q) return;
    const t = setTimeout(() => onSearch(next), TYPE_PAUSE_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the typed text starts a search
  }, [text]);
  return (
    <SearchBar
      editable
      placeholder="دنبال چه رستوران یا غذایی؟"
      value={text}
      onInput={setText}
      showFilter
      filterCount={filterCount ? toFaDigits(filterCount) : undefined}
      onFilter={onFilter}
    />
  );
}

/**
 * `/restaurants` (KAN-146; design parity KAN-185): text search, categories, the customer app's filters and
 * sort, all kept in the URL so a reload, a shared link and browser back show the same list. Paged
 * GET /restaurants.
 */
export default function RestaurantsPage() {
  const query = useRouter((st) => st.match?.query);
  const state = parseListQuery(query);
  const { overlay, open, close } = useOverlay();
  const cityId = useSiteCity((st) => st.cityId);
  const home = useHomeSections(cityId);
  const list = useSiteRestaurantList(state.category, state.filters, state.q);
  const filterCount = activeCount(state.filters);
  const cats = home.status === 'success' ? (home.data.categories ?? []) : [];

  const update = (next: ListState) => replace('restaurants', {}, serializeListQuery(next));
  const reset = () => update({ category: 'all', filters: DEFAULT_FILTERS });

  return (
    <PageContainer>
      <div className={s.page}>
        <div className={s.head}>
          <h1 className={s.title}>رستوران‌ها</h1>
        </div>
        <ListSearch
          q={state.q ?? ''}
          filterCount={filterCount}
          onSearch={(q) => update({ ...state, q })}
          onFilter={() => open('filter')}
        />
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
            text: state.q
              ? 'عبارت جست‌وجو، فیلترها یا دسته‌بندی را تغییر دهید.'
              : 'فیلترها یا دسته‌بندی را تغییر دهید.',
            action:
              filterCount > 0 || state.category !== 'all' || state.q ? (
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
