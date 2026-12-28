import { AsyncView } from '../../components/AsyncView/AsyncView';
import { useContent } from '../../lib/publicData';
import { useRouter } from '../../router/router';
import { ContentBody } from './ContentBody';
import { StaticPage } from './StaticPage';

const TITLES = {
  terms: 'قوانین و مقررات',
  privacy: 'حریم خصوصی',
  cookies: 'سیاست کوکی',
  'partner-terms': 'قوانین همکاری رستوران‌ها',
};
const EMPTY = { art: 'dk-cafe', title: 'به‌زودی', text: 'متن این صفحه به‌زودی منتشر می‌شود.' };

/**
 * Terms, privacy and the cookie policy (`GET /content/{key}`; `cookies` is contract note 54, KAN-183). The
 * final legal text is an owner item (D-161).
 */
export default function LegalPage({ kind }: { kind?: keyof typeof TITLES }) {
  const route = useRouter((st) => st.match?.name);
  const key =
    kind ??
    (route === 'privacy' || route === 'cookies'
      ? route
      : route === 'partnerTerms'
        ? 'partner-terms'
        : 'terms');
  const content = useContent(key);
  return (
    <StaticPage title={content.data?.title || TITLES[key]}>
      <AsyncView loading="page" state={content} isEmpty={(data) => !data.body} empty={EMPTY}>
        {(data) => <ContentBody accordion body={data.body ?? ''} />}
      </AsyncView>
    </StaticPage>
  );
}
