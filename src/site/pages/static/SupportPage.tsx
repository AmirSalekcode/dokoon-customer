import { EmptyState } from '@/components/library/EmptyState';
import { AsyncView } from '../../components/AsyncView/AsyncView';
import { ContactLink } from '../../components/ContactLink/ContactLink';
import { completeFaqs, FaqList } from '../../components/FaqList/FaqList';
import { useSupportInfo } from '../../lib/publicData';
import { safeUrl } from '../../lib/safeUrl';
import { StaticPage } from './StaticPage';
import { SupportMessage } from './SupportMessage';
import s from './static.module.css';

/** The contract leaves a contact untyped; this is the shape the apps use. */
interface Contact {
  title?: string;
  sub?: string;
  href?: string;
}

const EMPTY = { art: 'dk-cafe', title: 'به‌زودی', text: 'راه‌های ارتباط با ما به‌زودی اینجا می‌آید.' };

/** «ارتباط با ما»: the server's contacts and questions, nothing made up (D-154), and a message (KAN-177). */
export default function SupportPage() {
  const info = useSupportInfo();
  return (
    <StaticPage title="ارتباط با ما">
      <AsyncView state={info} empty={EMPTY}>
        {(data) => {
          const contacts = ((data.contacts ?? []) as Contact[]).flatMap((c) =>
            c.title && safeUrl(c.href) ? [{ title: c.title, sub: c.sub, href: c.href! }] : [],
          );
          const faqs = completeFaqs(data.faqs);
          return (
            <>
              {contacts.length ? (
                contacts.map((c) => <ContactLink key={c.href} {...c} />)
              ) : (
                <EmptyState level={2} {...EMPTY} />
              )}
              {faqs.length ? (
                <>
                  <h2 className={s.heading}>پرسش‌های متداول</h2>
                  <FaqList faqs={faqs} />
                </>
              ) : null}
            </>
          );
        }}
      </AsyncView>
      <SupportMessage />
    </StaticPage>
  );
}
