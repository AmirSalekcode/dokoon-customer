import { EmptyState } from '@/components/library/EmptyState';
import { socialIcon } from '@/lib/socialIcons';
import { AsyncView } from '../../components/AsyncView/AsyncView';
import { ContactLink } from '../../components/ContactLink/ContactLink';
import { completeFaqs, FaqList } from '../../components/FaqList/FaqList';
import { SocialLink } from '../../components/SocialLink/SocialLink';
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

interface Social {
  title?: string;
  handle?: string;
  url?: string;
}

/**
 * «ارتباط با ما» (design `social`, KAN-189): intro, «راه‌های ارتباطی», «شبکه‌های اجتماعی», then the questions
 * and a message (KAN-177). Only the server's contacts and networks, nothing made up (D-154).
 */
export default function SupportPage() {
  const info = useSupportInfo();
  return (
    <StaticPage title="ارتباط با ما">
      <p className={s.intro}>هر سؤال یا مشکلی داشتید، از این راه‌ها با ما در تماس باشید.</p>
      <h2 className={s.heading}>راه‌های ارتباطی</h2>
      <AsyncView loading="page" state={info} empty={EMPTY}>
        {(data) => {
          const contacts = ((data.contacts ?? []) as Contact[]).flatMap((c) =>
            c.title && safeUrl(c.href) ? [{ title: c.title, sub: c.sub, href: c.href! }] : [],
          );
          const socials = ((data.socials ?? []) as Social[]).flatMap((x) =>
            x.title && safeUrl(x.url) ? [{ title: x.title, handle: x.handle ?? '', url: x.url! }] : [],
          );
          const faqs = completeFaqs(data.faqs);
          return (
            <>
              {contacts.length ? (
                contacts.map((c) => <ContactLink key={c.href} {...c} />)
              ) : (
                <EmptyState level={2} {...EMPTY} />
              )}
              {socials.length ? (
                <>
                  <h2 className={s.heading}>شبکه‌های اجتماعی</h2>
                  <p className={s.intro}>از اخبار، تخفیف‌ها و جشنواره‌های دکون باخبر شوید.</p>
                  {socials.map((x) => (
                    <SocialLink
                      key={x.url}
                      title={x.title}
                      handle={x.handle}
                      d={socialIcon(x.url)}
                      href={x.url}
                    />
                  ))}
                </>
              ) : null}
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
