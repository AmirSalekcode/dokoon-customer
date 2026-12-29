import { ApiError } from '@/api/errors';
import type { RestaurantCard as Card } from '@/api/types';
import { unwrap } from '@/api/useApi';
import { EmptyState } from '@/components/library/EmptyState';
import { RestaurantCard } from '@/components/library/RestaurantCard';
import { Art } from '@/components/primitives/Art';
import { toRestaurantCardVM } from '@/features/viewmodels';
import { siteApi } from '../../auth/session';
import { AsyncView } from '../../components/AsyncView/AsyncView';
import { CardGrid } from '../../components/CardGrid/CardGrid';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { useSiteQuery } from '../../lib/useSiteQuery';
import { go, useRouter } from '../../router/router';
import { buildPath } from '../../router/routes';
import { campaignSeo } from '../../seo/pageSeo';
import { usePageSeo } from '../../seo/usePageMeta';
import s from './OffersPage.module.css';

/**
 * The campaign and its restaurants. The contract has no batch endpoint for cards by id (contract note 14),
 * so each restaurant is read on its own; one that fails (removed, hidden) is skipped.
 */
async function loadCampaign(id: string) {
  if (!id) throw new ApiError({ status: 404, kind: 'e404' });
  const campaign = await unwrap(siteApi().GET('/campaigns/{id}', { params: { path: { id } } }));
  const settled = await Promise.allSettled(
    (campaign.restaurantIds ?? []).map((rid) =>
      unwrap(siteApi().GET('/restaurants/{id}', { params: { path: { id: rid } } })),
    ),
  );
  const restaurants: Card[] = settled.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  return { campaign, restaurants };
}

/** `/campaign/:id` (KAN-150): banner, text as paragraphs (never HTML) and the participating restaurants. */
export default function CampaignPage() {
  const id = useRouter((st) => st.match?.params.id ?? '');
  const data = useSiteQuery(() => loadCampaign(id), [id]);
  usePageSeo(data.status === 'success' ? campaignSeo(data.data.campaign) : undefined);
  return (
    <PageContainer>
      <div className={s.page}>
        <AsyncView loading="grid" state={data} empty={{ title: 'کمپین پیدا نشد' }}>
          {({ campaign, restaurants }) => (
            <>
              <div className={s.hero}>
                <h1 className={s.title}>{campaign.title}</h1>
                <Art src={campaign.imageUrl} name={campaign.title} className={s.heroArt} />
              </div>
              {(campaign.text ?? '')
                .split('\n\n')
                .filter(Boolean)
                .map((p, i) => (
                  <p key={i} className={s.text}>
                    {p}
                  </p>
                ))}
              <section aria-labelledby="cp-rests">
                <h2 id="cp-rests" className={s.head}>
                  رستوران‌های این کمپین
                </h2>
                {restaurants.length === 0 ? (
                  <EmptyState
                    title="رستوران‌های این کمپین فعلاً در دسترس نیستند"
                    text="کمی بعد دوباره سر بزنید."
                  />
                ) : (
                  <CardGrid label="رستوران‌های این کمپین">
                    {restaurants.map((r) => (
                      <RestaurantCard
                        key={r.id}
                        r={toRestaurantCardVM(r)}
                        onOpen={() => go('restaurant', { id: r.id! })}
                        href={buildPath('restaurant', { id: r.id! })}
                      />
                    ))}
                  </CardGrid>
                )}
              </section>
            </>
          )}
        </AsyncView>
      </div>
    </PageContainer>
  );
}
