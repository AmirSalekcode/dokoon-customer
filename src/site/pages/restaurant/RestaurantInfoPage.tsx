import { feeValue } from '@/features/viewmodels';
import { unwrap } from '@/api/useApi';
import { ContactRow } from '@/components/library/ContactRow';
import { InfoList } from '@/components/library/InfoList';
import { Art } from '@/components/primitives/Art';
import { formatDecimal, formatNumber, toFaDigits } from '@/lib/format';
import { siteApi } from '../../auth/session';
import { AsyncView } from '../../components/AsyncView/AsyncView';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { useSiteQuery } from '../../lib/useSiteQuery';
import { useRouter } from '../../router/router';
import { restaurantInfoSeo } from '../../seo/pageSeo';
import { usePageSeo } from '../../seo/usePageMeta';
import s from './RestaurantInfoPage.module.css';

/** `/r/:id/info` (KAN-148; design restaurant row KAN-185; no minimum order, D-151): address, hours, rating, delivery terms and contact of one restaurant. */
export default function RestaurantInfoPage() {
  const id = useRouter((st) => st.match?.params.id ?? '');
  const data = useSiteQuery(() => unwrap(siteApi().GET('/restaurants/{id}', { params: { path: { id } } })), [id]);
  usePageSeo(data.status === 'success' ? restaurantInfoSeo(data.data) : undefined);
  return (
    <PageContainer>
      <AsyncView loading="page" state={data} empty={{ title: 'رستوران پیدا نشد' }}>
        {(r) => (
          <div className={s.body}>
            <div className={s.row}>
              <Art src={r.coverUrl} name={r.name} className={s.logo} />
              <div className={s.titles}>
                <h1 className={s.name}>{r.name}</h1>
                {r.sub ? <p className={s.sub}>{r.sub}</p> : null}
              </div>
            </div>
            {r.open === false ? (
              <p className={s.closed} role="status">
                بسته است — بازشدن بعدی: {r.opensNext || 'نامشخص'}
              </p>
            ) : null}
            <section aria-label="مشخصات رستوران">
              <InfoList
                rows={[
                  { label: 'نشانی', value: r.address || '—' },
                  { label: 'ساعت کاری', value: r.hours || '—' },
                  {
                    label: 'امتیاز',
                    value: r.rating
                      ? `${formatDecimal(r.rating)} از ۵ (${formatNumber(r.reviews ?? 0)} نظر)`
                      : 'هنوز امتیازی ثبت نشده',
                  },
                ]}
              />
            </section>
            <section aria-labelledby="ri-delivery">
              <h2 id="ri-delivery" className={s.head}>
                شرایط ارسال
              </h2>
              <InfoList
                rows={[
                  {
                    label: 'زمان ارسال',
                    value:
                      r.etaMin != null && r.etaMax != null
                        ? `${toFaDigits(r.etaMin)} تا ${toFaDigits(r.etaMax)} دقیقه`
                        : '—',
                  },
                  { label: 'هزینه‌ی ارسال', value: feeValue(r.fee) },
                  { label: 'روش پرداخت', value: r.allowCash ? 'آنلاین و نقدی هنگام تحویل' : 'فقط آنلاین' },
                ]}
              />
            </section>
            {r.phone ? (
              <section aria-labelledby="ri-contact">
                <h2 id="ri-contact" className={s.head}>
                  تماس
                </h2>
                <ContactRow nameFromContent title={r.name ?? ''} sub={toFaDigits(r.phone)} href={`tel:${r.phone}`} />
              </section>
            ) : null}
          </div>
        )}
      </AsyncView>
    </PageContainer>
  );
}
