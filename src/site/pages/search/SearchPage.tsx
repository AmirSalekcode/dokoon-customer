import { usePlaceQuery } from '@/lib/place';
import { useEffect, useState } from 'react';
import type { FoodHit, RestaurantCard } from '@/api/types';
import { unwrap } from '@/api/useApi';
import { FilterChip } from '@/components/library/FilterChip';
import { ListRow } from '@/components/library/ListRow';
import { SearchBar } from '@/components/library/SearchBar';
import { SEARCH_DEBOUNCE_MS, normalizeQuery, recentList, useSearch } from '@/features/discovery/search';
import { foodDiscountVM } from '@/features/viewmodels';
import { formatDecimal, formatMoney, formatNumber } from '@/lib/format';
import { siteApi } from '../../auth/session';
import { searchSeo } from '../../seo/pageSeo';
import { usePageSeo } from '../../seo/usePageMeta';
import { AsyncView } from '../../components/AsyncView/AsyncView';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { useSiteQuery } from '../../lib/useSiteQuery';
import { go, replace, useRouter } from '../../router/router';
import s from './SearchPage.module.css';

const PLACEHOLDER = 'رستوران یا غذا را جست‌وجو کنید';

/**
 * `/search?q=` (KAN-147). The text box is local; after a pause the normalized query goes to the URL and
 * the URL drives GET /search, so reload and back show the same results. Everything the visitor typed is
 * rendered as React text, never as HTML.
 */
export default function SearchPage() {
  const urlQ = useRouter((st) => st.match?.query?.q ?? '');
  const [text, setText] = useState(urlQ);
  const typed = normalizeQuery(text);
  const { recent: localRecent, remember, clearRecent } = useSearch();

  // Debounce: only the last keystroke of a burst reaches the URL (and so the server).
  useEffect(() => {
    if (typed === normalizeQuery(urlQ)) return;
    const t = setTimeout(() => replace('search', {}, typed ? { q: typed } : {}), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [typed, urlQ]);

  const q = normalizeQuery(urlQ);
  usePageSeo(searchSeo(q));
  const suggestions = useSiteQuery(() => unwrap(siteApi().GET('/search/suggestions')), []);
  const at = usePlaceQuery();
  const results = useSiteQuery(
    () =>
      q ? unwrap(siteApi().GET('/search', { params: { query: { q, ...at.query } } })) : Promise.resolve(null),
    [q, at.key],
  );

  const serverRecent = suggestions.status === 'success' ? suggestions.data.recent : undefined;
  const recent = recentList(localRecent, serverRecent);
  const popular = suggestions.status === 'success' ? (suggestions.data.popular ?? []) : [];
  const pick = (t: string) => {
    setText(t);
    replace('search', {}, { q: normalizeQuery(t) });
  };
  const chips = (label: string, items: string[]) =>
    items.map((t) => <FilterChip key={`${label}-${t}`} label={t} onPick={() => pick(t)} />);

  const openRestaurant = (r: RestaurantCard) => {
    remember(q, serverRecent);
    go('restaurant', { id: r.id! });
  };
  const openFood = (h: FoodHit) => {
    remember(q, serverRecent);
    go('restaurant', { id: h.restaurant?.id ?? h.food!.restaurantId! }, { food: h.food!.id! });
  };

  return (
    <PageContainer>
      <div className={s.page}>
        <h1 className={s.h1}>جست‌وجو</h1>
        <SearchBar placeholder={PLACEHOLDER} editable autoFocus={!urlQ} value={text} onInput={setText} />

        {!q ? (
          <>
            {recent.length > 0 ? (
              <section aria-labelledby="sr-recent">
                <div className={s.head}>
                  <h2 id="sr-recent" className={s.title}>
                    جست‌وجوهای اخیر
                  </h2>
                  <button type="button" className={s.clear} onClick={clearRecent}>
                    پاک کردن
                  </button>
                </div>
                <div className={s.chips}>{chips('r', recent)}</div>
              </section>
            ) : null}
            {popular.length > 0 ? (
              <section aria-labelledby="sr-popular">
                <h2 id="sr-popular" className={`${s.title} ${s.head}`}>
                  جست‌وجوهای محبوب
                </h2>
                <div className={s.chips}>{chips('p', popular)}</div>
              </section>
            ) : null}
          </>
        ) : (
          <AsyncView
            loading="grid"
            state={results}
            isEmpty={(d) => !d || (d.restaurants ?? []).length + (d.foods ?? []).length === 0}
            empty={{
              art: 'dk-all',
              title: 'نتیجه‌ای پیدا نشد',
              text: `برای «${q}» چیزی پیدا نشد. عبارت دیگری را امتحان کنید.`,
            }}
          >
            {(data) => (
              <>
                <p className={s.summary}>نتیجه‌ها برای «{q}»</p>
                {(data?.restaurants ?? []).length > 0 ? (
                  <section aria-labelledby="sr-rests">
                    <h2 id="sr-rests" className={`${s.title} ${s.head}`}>
                      رستوران‌ها
                    </h2>
                    <div className={s.list}>
                      {(data?.restaurants ?? []).map((r) => (
                        <ListRow
                          key={r.id}
                          title={r.name ?? ''}
                          sub={[
                            r.sub,
                            r.distanceKm != null ? `${formatDecimal(r.distanceKm)} کیلومتر` : null,
                            r.open === false ? 'بسته' : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                          meta={r.rating ? `★ ${formatDecimal(r.rating)}` : undefined}
                          art={r.coverUrl}
                          onTap={() => openRestaurant(r)}
                        />
                      ))}
                    </div>
                  </section>
                ) : null}
                {(data?.foods ?? []).length > 0 ? (
                  <section aria-labelledby="sr-foods">
                    <h2 id="sr-foods" className={`${s.title} ${s.head}`}>
                      غذاها
                    </h2>
                    <div className={s.list}>
                      {(data?.foods ?? []).map((h) => (
                        <ListRow
                          key={`${h.restaurant?.id}-${h.food!.id}`}
                          title={h.food!.title ?? ''}
                          sub={h.restaurant?.name}
                          meta={h.food!.price != null ? formatMoney(h.food!.price) : undefined}
                          metaOld={foodDiscountVM(h.food!) ? formatNumber(h.food!.oldPrice ?? 0) : undefined}
                          badge={foodDiscountVM(h.food!)?.badge}
                          art={h.food!.imageUrl}
                          onTap={() => openFood(h)}
                        />
                      ))}
                    </div>
                  </section>
                ) : null}
              </>
            )}
          </AsyncView>
        )}
      </div>
    </PageContainer>
  );
}
