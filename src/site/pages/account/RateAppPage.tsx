import { Art } from '@/components/primitives/Art';
import { siteConfig } from '../../config/site';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import s from './account.module.css';
import { BRAND } from '@/brand';

/**
 * `/account/rate-app` (KAN-158): links to the app's page on Bazaar and Myket from the public config
 * (`VITE_SITE_BAZAAR_URL`, `VITE_SITE_MYKET_URL`); a store without a link is not shown.
 */
export default function RateAppPage() {
  const stores = [
    { name: 'بازار', href: siteConfig.bazaarUrl },
    { name: 'مایکت', href: siteConfig.myketUrl },
  ].filter((x): x is { name: string; href: string } => !!x.href);
  return (
    <PageContainer className={`${s.page} ${s.narrow} ${s.center}`}>
      <Art src="dk-cake" className={s.art} />
      <h1 className={s.title}>امتیاز به اپ {BRAND.name}</h1>
      {stores.length ? (
        <>
          <p className={s.note}>اگر از {BRAND.name} راضی هستید، در فروشگاه اپ به آن امتیاز بدهید.</p>
          <div className={s.stores}>
            {stores.map((st) => (
              <a key={st.name} className={s.store} href={st.href} target="_blank" rel="noopener noreferrer">
                امتیاز در {st.name}
              </a>
            ))}
          </div>
        </>
      ) : (
        <p className={s.note}>صفحه‌ی اپ در فروشگاه‌ها به‌زودی اضافه می‌شود.</p>
      )}
    </PageContainer>
  );
}
