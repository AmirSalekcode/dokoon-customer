import type { LatLng } from '@/api/types';
import { usePlaceQuery } from '@/lib/place';
import { orElse, unwrap } from '@/api/useApi';
import { CouponCard } from '@/components/library/CouponCard';
import { ListRow } from '@/components/library/ListRow';
import { RestaurantCard } from '@/components/library/RestaurantCard';
import { applyPromoCode } from '@/features/promos';
import { toRestaurantCardVM } from '@/features/viewmodels';
import { siteApi } from '../../auth/session';
import { AsyncView } from '../../components/AsyncView/AsyncView';
import { CardGrid } from '../../components/CardGrid/CardGrid';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { useSiteQuery } from '../../lib/useSiteQuery';
import { go } from '../../router/router';
import { buildPath } from '../../router/routes';
import { activePromos } from './activePromos';
import s from './OffersPage.module.css';

const loadOffers = async (at: Partial<LatLng>) => {
  const [promos, rests, camps] = await Promise.all([
    // The server lists codes per user: a guest has none (401), and still sees the rest of the page.
    orElse(unwrap(siteApi().GET('/promos')), [401], []),
    unwrap(siteApi().GET('/restaurants', { params: { query: { hasDiscount: true, ...at } } })),
    unwrap(siteApi().GET('/campaigns')),
  ]);
  return { promos: activePromos(promos), discounted: rests.items ?? [], camps };
};

/**
 * `/offers` (KAN-150): public promo codes, discounted restaurants and campaigns, like the app's offers
 * tab. Expired promo codes are left out; a section with nothing in it is hidden.
 */
export default function OffersPage() {
  const at = usePlaceQuery();
  const data = useSiteQuery(() => loadOffers(at.query), [at.key]);
  return (
    <PageContainer>
      <div className={s.page}>
        <h1 className={s.title}>تخفیف‌ها</h1>
        <AsyncView
          loading="grid"
          state={data}
          isEmpty={(d) => d.promos.length + d.discounted.length + d.camps.length === 0}
          empty={{
            art: 'dk-mix',
            title: 'فعلاً تخفیفی نیست',
            text: 'کدها و پیشنهادهای تازه این‌جا نمایش داده می‌شوند.',
          }}
        >
          {({ promos, discounted, camps }) => (
            <>
              {promos.length > 0 ? (
                <section aria-labelledby="of-codes">
                  <h2 id="of-codes" className={s.head}>
                    کدهای تخفیف
                  </h2>
                  <div className={s.coupons}>
                    {promos.map((p) => (
                      <CouponCard
                        key={p.code}
                        badge={p.badge ?? ''}
                        title={p.title ?? ''}
                        sub={p.sub}
                        code={p.code ?? ''}
                        onUse={() => void applyPromoCode(p.code ?? '')}
                      />
                    ))}
                  </div>
                </section>
              ) : null}
              {discounted.length > 0 ? (
                <section aria-labelledby="of-rests">
                  <h2 id="of-rests" className={s.head}>
                    رستوران‌های تخفیف‌دار
                  </h2>
                  <CardGrid label="رستوران‌های تخفیف‌دار">
                    {discounted.map((r) => (
                      <RestaurantCard
                        key={r.id}
                        r={toRestaurantCardVM(r)}
                        onOpen={() => go('restaurant', { id: r.id! })}
                        href={buildPath('restaurant', { id: r.id! })}
                      />
                    ))}
                  </CardGrid>
                </section>
              ) : null}
              {camps.length > 0 ? (
                <section aria-labelledby="of-camps">
                  <h2 id="of-camps" className={s.head}>
                    کمپین‌ها
                  </h2>
                  <div className={s.list}>
                    {camps.map((c) => (
                      <ListRow
                        key={c.id}
                        title={c.title ?? ''}
                        sub={c.text}
                        art={c.imageUrl}
                        onTap={() => go('campaign', { id: c.id! })}
                      />
                    ))}
                  </div>
                </section>
              ) : null}
            </>
          )}
        </AsyncView>
      </div>
    </PageContainer>
  );
}
