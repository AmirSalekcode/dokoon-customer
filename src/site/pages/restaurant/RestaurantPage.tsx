import { useEffect, useMemo, useState } from 'react';
import { unwrap } from '@/api/useApi';
import { cartCount, cartItemsTotal, qtyOfFood, useCart } from '@/cart/cart';
import { CartSummary } from '@/components/library/CartSummary';
import { EmptyState } from '@/components/library/EmptyState';
import { FilterChip } from '@/components/library/FilterChip';
import { FoodCard } from '@/components/library/FoodCard';
import { RestaurantHeader } from '@/components/library/RestaurantHeader';
import { SearchBar } from '@/components/library/SearchBar';
import { Icon } from '@/components/primitives/Icon';
import { oldUnitPriceWith, toFoodCardVM, toRestaurantHeaderVM, visibleGroups } from '@/features/viewmodels';
import { formatNumber, normalizeDigits, toFaDigits } from '@/lib/format';
import { toast } from '@/ui/toast';
import { siteApi, useSiteSession } from '../../auth/session';
import { AsyncView } from '../../components/AsyncView/AsyncView';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { useSiteQuery } from '../../lib/useSiteQuery';
import { useOverlay } from '../../overlay/useOverlay';
import { back, go, goUrl, openOverlay, useRouter } from '../../router/router';
import { buildPath } from '../../router/routes';
import { CartColumn } from '../../cart/CartColumn';
import { SITE_ORIGIN } from '../../seo/siteEnv';
import { restaurantSeo } from '../../seo/pageSeo';
import { usePageSeo } from '../../seo/usePageMeta';
import { CartReplaceDialog } from './CartReplaceDialog';
import { FoodOverlay } from './FoodOverlay';
import s from './RestaurantPage.module.css';
import { activeCategory } from './scrollSpy';
import { BRAND } from '@/brand';

/** Match Persian text loosely: ignore ZWNJ/spaces and Arabic ي/ك variants. */
const norm = (t: string) =>
  normalizeDigits(t).replace(/[‌\s]/g, '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').toLowerCase();

/** Height of the sticky chip bar (plus the site header) the sections scroll under, px. */
const STICKY_LINE = 140;

async function share(name: string) {
  const url = window.location.origin + window.location.pathname;
  try {
    if (navigator.share) await navigator.share({ title: name, text: `${name} در ${BRAND.name}`, url });
    else {
      await navigator.clipboard.writeText(url);
      toast('لینک رستوران کپی شد');
    }
  } catch {
    /* the visitor closed the share sheet */
  }
}

/**
 * The heart (KAN-158, D-155: favourite restaurants only): a guest is sent to sign in and comes back; a
 * failed change is rolled back.
 */
function useFavorite(id: string, initial: boolean) {
  const signedIn = useSiteSession((st) => st.customer === 'in');
  const [fav, setFav] = useState(initial);
  const toggle = async () => {
    if (!signedIn) {
      goUrl(buildPath('login', {}, { after: window.location.pathname }));
      return;
    }
    const next = !fav;
    setFav(next);
    try {
      const init = { params: { path: { id } } };
      const { error } = next
        ? await siteApi().PUT('/favorites/restaurants/{id}', init)
        : await siteApi().DELETE('/favorites/restaurants/{id}', init);
      if (error !== undefined) throw error;
      toast(next ? 'به علاقه‌مندی‌ها اضافه شد' : 'از علاقه‌مندی‌ها حذف شد');
    } catch {
      setFav(!next);
      toast('انجام نشد. دوباره تلاش کنید.', 'error');
    }
  };
  return { fav, toggle };
}

const loadRestaurant = async (id: string) => {
  const [r, menu] = await Promise.all([
    unwrap(siteApi().GET('/restaurants/{id}', { params: { path: { id } } })),
    unwrap(siteApi().GET('/restaurants/{id}/menu', { params: { path: { id } } })),
  ]);
  return { r, menu };
};
type Loaded = Awaited<ReturnType<typeof loadRestaurant>>;

/**
 * `/r/:id` (KAN-148): header, sticky category chips that follow the scroll, the menu, and on a wide
 * screen a side summary of the cart. Prices shown are the server's; the closed restaurant cannot be
 * ordered from. The food sheet (`?food=`) and its option rules arrive with KAN-149.
 */
export default function RestaurantPage() {
  const id = useRouter((st) => st.match?.params.id ?? '');
  const data = useSiteQuery(() => loadRestaurant(id), [id]);

  return (
    <PageContainer>
      <AsyncView loading="restaurant" state={data} empty={{ title: 'رستوران پیدا نشد' }}>
        {(d) => <Menu {...d} />}
      </AsyncView>
    </PageContainer>
  );
}

function Menu({ r, menu }: Loaded) {
  const cart = useCart();
  const { overlay } = useOverlay();
  usePageSeo(restaurantSeo(r, menu, overlay?.kind === 'food' ? overlay.value : undefined, SITE_ORIGIN));
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<string | null>(null);

  const sections = useMemo(() => {
    const q = norm(query);
    return menu
      .map((c) => ({
        ...c,
        foods: (c.foods ?? []).filter((f) => !q || norm(`${f.title} ${f.desc ?? ''}`).includes(q)),
      }))
      .filter((c) => c.foods.length > 0);
  }, [menu, query]);

  // Scroll-spy: the chip of the section under the sticky bar is the selected one.
  useEffect(() => {
    const onScroll = () => {
      const tops = sections.map((c) => ({
        id: c.id!,
        top: (document.getElementById(`cat-${c.id}`)?.getBoundingClientRect().top ?? Infinity) + window.scrollY,
      }));
      setTab(activeCategory(tops, window.scrollY + STICKY_LINE));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [sections]);

  // Deep link `/r/:id#<categoryId>` scrolls to that category once the menu is there.
  useEffect(() => {
    const hash = decodeURIComponent(window.location.hash.slice(1));
    if (hash) document.getElementById(`cat-${hash}`)?.scrollIntoView({ block: 'start' });
  }, []);

  const favorite = useFavorite(r.id ?? '', !!r.isFavorite);
  const orderable = r.open !== false;
  const allowExtras = r.allowExtras !== false;
  const inThisCart = cart.restaurant?.id === r.id && cart.lines.length > 0;
  const hasMenu = r.hasMenu !== false && menu.length > 0;

  const jump = (catId: string) => {
    setTab(catId);
    document.getElementById(`cat-${catId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const summary = inThisCart ? (
    <CartSummary
      count={toFaDigits(cartCount(cart))}
      total={formatNumber(cartItemsTotal(cart))}
      onOpen={() => go('cart')}
    />
  ) : null;

  return (
    <div className={s.page}>
      {/* Design v2 (KAN-195): from 1100px the cart column runs beside the whole page, cover included. */}
      <div className={hasMenu ? s.layout : undefined}>
        <div className={s.main}>
      <RestaurantHeader
        r={{ ...toRestaurantHeaderVM(r), fav: favorite.fav }}
        onFav={() => void favorite.toggle()}
        onBack={() => back()}
        onShare={() => void share(r.name ?? '')}
      />
      <button type="button" className={s.infoBtn} onClick={() => go('restinfo', { id: r.id! })}>
        <Icon name="info" size={20} />
        اطلاعات رستوران و ساعت کاری
      </button>

      {overlay?.kind === 'food' ? <FoodOverlay foodId={overlay.value} restaurant={r} /> : null}
      {overlay?.kind === 'confirm' ? <CartReplaceDialog /> : null}

      {!hasMenu ? (
        <EmptyState
          art="dk-cafe"
          title="منو به‌زودی اضافه می‌شود"
          text="این رستوران هنوز منوی خود را کامل نکرده است."
        />
      ) : (
        <>
            <div className={s.search}>
              <SearchBar placeholder="جست‌وجو در منوی رستوران" editable value={query} onInput={setQuery} />
            </div>
            <nav className={s.tabs} aria-label="دسته‌بندی منو">
              {menu.map((c) => (
                <FilterChip
                  key={c.id}
                  label={c.title ?? ''}
                  selected={tab === c.id}
                  onPick={() => jump(c.id!)}
                />
              ))}
            </nav>
            {sections.length === 0 ? (
              <EmptyState title="غذایی پیدا نشد" text="عبارت دیگری را جست‌وجو کنید." />
            ) : (
              sections.map((c) => (
                <section key={c.id} aria-labelledby={`cat-${c.id}`}>
                  <h2 id={`cat-${c.id}`} className={s.sectionHead}>
                    {c.title}
                  </h2>
                  <div className={s.foods}>
                    {c.foods.map((f) => {
                      const q = qtyOfFood(cart, f.id!);
                      const lines = cart.lines.filter((l) => l.foodId === f.id);
                      const hasGroups = visibleGroups(f, allowExtras).length > 0;
                      const openSheet = () => openOverlay('food', f.id!);
                      const add = () => {
                        // Options need the food sheet; a plain food goes straight in.
                        if (hasGroups) return openSheet();
                        const res = cart.add(
                          { id: r.id!, name: r.name! },
                          {
                            foodId: f.id!,
                            title: f.title!,
                            imageUrl: f.imageUrl,
                            unitPrice: f.price!,
                            oldUnitPrice: oldUnitPriceWith(f, [], {}),
                            options: [],
                          },
                        );
                        // Another restaurant's cart: ask first.
                        if (res === 'needs-confirm') openOverlay('confirm');
                        else toast('به سبد خرید اضافه شد', 'success');
                      };
                      return (
                        <FoodCard
                          key={f.id}
                          f={toFoodCardVM(f, { orderable, allowExtras })}
                          qtyText={inThisCart && q ? toFaDigits(q) : ''}
                          onOpen={openSheet}
                          href={buildPath('restaurant', { id: r.id! }, { food: f.id })}
                          onAdd={add}
                          onInc={() => lines[0] && cart.inc(lines[0].lineId)}
                          onDec={() => lines[0] && cart.dec(lines[0].lineId)}
                        />
                      );
                    })}
                  </div>
                </section>
              ))
            )}
        </>
      )}
        </div>
        {hasMenu && summary ? <div className={s.side}>{summary}</div> : null}
        {hasMenu ? (
          <aside className={s.cartCol} aria-label="سبد خرید">
            <CartColumn restaurantId={r.id!} art={r.coverUrl} />
          </aside>
        ) : null}
      </div>
    </div>
  );
}

