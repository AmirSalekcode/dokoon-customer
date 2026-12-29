import { sectionTitle } from '@/lib/homeSections';
import { useEffect, useState } from 'react';
import { Button } from '@/components/base/Button';
import { Art } from '@/components/primitives/Art';
import { SearchBar } from '@/components/library/SearchBar';
import { DEFAULT_FILTERS, activeCount, type Filters, type SortKey } from '@/features/discovery/filters';
import { formatNumber, toFaDigits } from '@/lib/format';
import { AsyncView } from '../../components/AsyncView/AsyncView';
import { RestCard } from '../../components/RestCard/RestCard';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { useSiteCity } from '../../lib/city';
import { useCities, useHomeSections } from '../../lib/publicData';
import { useOverlay } from '../../overlay/useOverlay';
import { go, replace, useRouter } from '../../router/router';
import { buildPath } from '../../router/routes';
import { FilterPanel, SORTS } from './FilterPanel';
import { listStats } from './listStats';
import { parseListQuery, Q_MAX, serializeListQuery, type ListState } from './filterQuery';
import { restaurantListSeo } from '../../seo/pageSeo';
import { usePageSeo } from '../../seo/usePageMeta';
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

/** One-tap filters over the list; the full sheet stays behind the search bar's filter button. */
const QUICK: { key: 'openNow' | 'hasDiscount' | 'rated'; label: string }[] = [
  { key: 'openNow', label: 'باز است' },
  { key: 'hasDiscount', label: 'تخفیف‌دار' },
  { key: 'rated', label: 'امتیاز ۴ به بالا' },
];

function quickOn(f: Filters, key: (typeof QUICK)[number]['key']): boolean {
  return key === 'rated' ? f.minRating === 4 : f[key];
}
function quickToggle(f: Filters, key: (typeof QUICK)[number]['key']): Filters {
  if (key === 'rated') return { ...f, minRating: f.minRating === 4 ? null : 4 };
  return { ...f, [key]: !f[key] };
}

/**
 * `/restaurants` (KAN-146; design v2 KAN-193): a graphic hero with the city, live counts and the search; the
 * categories as picture tiles; one-tap filters and the sort; «today's pick» from the home sections; then the
 * image-led cards. Every list setting lives in the URL, so a reload, a shared link and browser back show the
 * same list. Paged GET /restaurants.
 */
export default function RestaurantsPage() {
  const query = useRouter((st) => st.match?.query);
  const state = parseListQuery(query);
  const { overlay, open, close } = useOverlay();
  const cityId = useSiteCity((st) => st.cityId);
  const cities = useCities();
  const home = useHomeSections(cityId);
  const list = useSiteRestaurantList(state.category, state.filters, state.q);
  const filterCount = activeCount(state.filters);
  const cats = home.status === 'success' ? (home.data.categories ?? []) : [];
  const cityList = cities.status === 'success' ? cities.data : [];
  const city = cityList.find((c) => c.id === cityId) ?? (cityList.length === 1 ? cityList[0] : undefined);
  const plain = state.category === 'all' && filterCount === 0 && !state.q;
  usePageSeo(
    restaurantListSeo({
      categoryTitle: cats.find((c) => c.id === state.category)?.title,
      cityName: city?.name,
      q: state.q,
      filtered: filterCount > 0,
    }),
  );
  const spot =
    home.status === 'success' ? home.data.sections?.find((x) => (x.restaurants?.length ?? 0) > 0) : undefined;
  const stats = list.first.status === 'success' ? listStats(list.items, !list.hasMore) : null;

  const update = (next: ListState) => replace('restaurants', {}, serializeListQuery(next));
  const reset = () => update({ category: 'all', filters: DEFAULT_FILTERS });
  const card = (r: (typeof list.items)[number], i: number, variant?: 'spot') => (
    <RestCard
      r={r}
      index={i}
      variant={variant}
      onOpen={() => go('restaurant', { id: r.id! })}
      href={buildPath('restaurant', { id: r.id! })}
    />
  );

  return (
    <PageContainer>
      <div className={s.page}>
        <section className={s.hero} aria-labelledby="list-title">
          <div className={s.art} aria-hidden="true">
            <span className={s.plate} />
            <Art src="art:dk-kebab" className={`${s.float} ${s.f1}`} />
            <Art src="art:dk-burger" className={`${s.float} ${s.f2}`} />
            <Art src="art:dk-pizza" className={`${s.float} ${s.f3}`} />
            <Art src="art:dk-cafe" className={`${s.float} ${s.f4}`} />
          </div>
          <h1 id="list-title" className={s.title}>
            {city?.name ? `رستوران‌های ${city.name}` : 'رستوران‌ها'}
          </h1>
          <p className={s.lead}>از کبابی محله تا کافه‌ی سر کوچه؛ زمان ارسال را خود رستوران اعلام می‌کند.</p>
          {stats ? (
            <ul className={s.kpis} aria-label="آمار رستوران‌ها">
              <li>
                <b>{formatNumber(stats.total)}</b> رستوران
              </li>
              <li>
                <b>{formatNumber(stats.open)}</b> همین حالا باز
              </li>
              {stats.discount ? (
                <li>
                  <b>{formatNumber(stats.discount)}</b> تخفیف‌دار
                </li>
              ) : null}
            </ul>
          ) : null}
        </section>
        <div className={s.search}>
          <ListSearch
            q={state.q ?? ''}
            filterCount={filterCount}
            onSearch={(q) => update({ ...state, q })}
            onFilter={() => open('filter')}
          />
        </div>

        {cats.length > 0 ? (
          <nav className={s.cats} aria-label="دسته‌بندی‌ها">
            {cats.map((c, i) => {
              const on = state.category === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  className={s.cat}
                  data-tint={i % 4}
                  aria-pressed={on}
                  onClick={() => update({ ...state, category: on ? 'all' : c.id! })}
                >
                  <span className={s.catArt}>
                    <Art src={c.imageUrl} name={c.title} />
                  </span>
                  <span className={s.catName}>{c.title}</span>
                </button>
              );
            })}
          </nav>
        ) : null}

        <div className={s.bar}>
          <div className={s.quick} role="group" aria-label="فیلتر سریع">
            {QUICK.map((q) => (
              <button
                key={q.key}
                type="button"
                className={s.chip}
                aria-pressed={quickOn(state.filters, q.key)}
                onClick={() => update({ ...state, filters: quickToggle(state.filters, q.key) })}
              >
                {q.label}
              </button>
            ))}
          </div>
          <label className={s.sort}>
            <span>مرتب‌سازی</span>
            <select
              value={state.filters.sort}
              onChange={(e) =>
                update({ ...state, filters: { ...state.filters, sort: e.target.value as SortKey } })
              }
            >
              {SORTS.map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {plain && spot?.restaurants ? (
          <section className={s.spotWrap} aria-labelledby="spot-title">
            <h2 id="spot-title" className={s.h2}>
              {sectionTitle(spot)}
            </h2>
            <div className={s.spot}>
              {spot.restaurants.slice(0, 2).map((r, i) => (
                <div key={r.id}>{card(r, i, 'spot')}</div>
              ))}
            </div>
          </section>
        ) : null}

        <AsyncView
          loading="grid"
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
              <h2 className={s.h2}>
                {plain ? 'همه‌ی رستوران‌ها' : 'نتیجه‌ها'}
                {stats ? <small className={s.count}>{formatNumber(stats.total)} مورد</small> : null}
              </h2>
              <ul className={s.grid} aria-label="لیست رستوران‌ها">
                {list.items.map((r, i) => (
                  <li key={r.id}>{card(r, i)}</li>
                ))}
              </ul>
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
