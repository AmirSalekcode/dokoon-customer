import { AsyncView } from '../../components/AsyncView/AsyncView';
import { completeFaqs, FaqList } from '../../components/FaqList/FaqList';
import { useSupportInfo } from '../../lib/publicData';
import { StaticPage } from './StaticPage';

const EMPTY = { art: 'dk-cafe', title: 'به‌زودی', text: 'پرسش‌های پرتکرار به‌زودی اینجا می‌آید.' };

export default function FaqPage() {
  const info = useSupportInfo();
  return (
    <StaticPage title="سؤالات پرتکرار">
      <AsyncView
        loading="page"
        state={info}
        isEmpty={(data) => !completeFaqs(data.faqs).length}
        empty={EMPTY}
      >
        {(data) => <FaqList faqs={completeFaqs(data.faqs)} />}
      </AsyncView>
    </StaticPage>
  );
}
