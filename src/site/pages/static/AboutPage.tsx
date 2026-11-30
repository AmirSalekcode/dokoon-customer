import { AsyncView } from '../../components/AsyncView/AsyncView';
import { useContent } from '../../lib/publicData';
import { SiteLink } from '../../router/SiteLink';
import { ContentBody } from './ContentBody';
import { StaticPage } from './StaticPage';
import s from './static.module.css';

const EMPTY = { art: 'dk-cafe', title: 'به‌زودی', text: 'معرفی دکون به‌زودی منتشر می‌شود.' };

export default function AboutPage() {
  const content = useContent('about');
  return (
    <StaticPage title={content.data?.title || 'درباره‌ی دکون'}>
      <AsyncView state={content} isEmpty={(data) => !data.body} empty={EMPTY}>
        {(data) => <ContentBody body={data.body ?? ''} />}
      </AsyncView>
      <nav className={s.links} aria-label="بیشتر">
        <SiteLink to="terms" className={s.link}>
          قوانین و مقررات
        </SiteLink>
        <SiteLink to="privacy" className={s.link}>
          حریم خصوصی
        </SiteLink>
        <SiteLink to="social" className={s.link}>
          شبکه‌های اجتماعی
        </SiteLink>
      </nav>
    </StaticPage>
  );
}
