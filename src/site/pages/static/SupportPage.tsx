import { Button } from '@/components/base/Button';
import { unwrap } from '@/api/useApi';
import { useMemo } from 'react';
import { EmptyState } from '@/components/library/EmptyState';
import { SupportContactCard } from '@/components/library/SupportContactCard';
import { SupportOrderCard } from '@/components/library/SupportOrderCard';
import { TicketRow } from '@/components/library/TicketRow';
import { statusText } from '@/features/orderStatus';
import { phoneMode, type SupportHoursLike, type TicketStatus } from '@/lib/support';
import { siteApi, useSiteSession } from '../../auth/session';
import { useSiteQuery } from '../../lib/useSiteQuery';
import { go, goUrl, useRouter } from '../../router/router';
import { buildPath } from '../../router/routes';
import { socialIcon } from '@/lib/socialIcons';
import { AsyncView } from '../../components/AsyncView/AsyncView';
import { ContactLink } from '../../components/ContactLink/ContactLink';
import { completeFaqs, FaqList } from '../../components/FaqList/FaqList';
import { SocialLink } from '../../components/SocialLink/SocialLink';
import { useSupportInfo } from '../../lib/publicData';
import { safeUrl } from '../../lib/safeUrl';
import { StaticPage } from './StaticPage';
import s from './static.module.css';
import { BRAND } from '@/brand';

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
  const signedIn = useSiteSession((st) => st.customer === 'in');
  const orderId = useRouter((st) => st.match?.query.order ?? '');
  const mode = useMemo(() => phoneMode(), []);
  const tickets = useSiteQuery(
    async () => (signedIn ? unwrap(siteApi().GET('/support/tickets')) : null),
    [signedIn],
  );
  const order = useSiteQuery(
    async () =>
      signedIn && orderId
        ? unwrap(siteApi().GET('/orders/{id}', { params: { path: { id: orderId } } }))
        : null,
    [signedIn, orderId],
  );
  // A guest's ticket goes through login and comes back (`/login?after=`), signed-in users open it directly.
  const newTicket = (query: Record<string, string> = {}) => {
    const url = buildPath('newticket', {}, query);
    if (signedIn) goUrl(url);
    else goUrl(buildPath('login', {}, { after: url }));
  };
  return (
    <StaticPage title="ارتباط با ما">
      <p className={s.intro}>هر سؤال یا مشکلی داشتید، از این راه‌ها با ما در تماس باشید.</p>
      <AsyncView loading="page" state={info} empty={EMPTY}>
        {(data) => {
          const contacts = ((data.contacts ?? []) as Contact[]).flatMap((c) =>
            c.title && safeUrl(c.href) ? [{ title: c.title, sub: c.sub, href: c.href! }] : [],
          );
          const socials = ((data.socials ?? []) as Social[]).flatMap((x) =>
            x.title && safeUrl(x.url) ? [{ title: x.title, handle: x.handle ?? '', url: x.url! }] : [],
          );
          const faqs = completeFaqs(data.faqs);
          // The order the card is for: the one this page was opened from, else the server's active order.
          let card: { id: string; number: string; status?: string; until: string | null } | null = null;
          if (signedIn && orderId) {
            const o = order.status === 'success' ? order.data : null;
            if (o)
              card = {
                id: orderId,
                number: o.number ?? '',
                status: statusText(o),
                until: o.urgentCallUntil ?? null,
              };
          } else if (signedIn && data.activeOrder?.id) {
            const a = data.activeOrder;
            card = { id: a.id!, number: a.number ?? '', until: a.urgentCallUntil ?? null };
          }
          const items = tickets.status === 'success' && tickets.data ? (tickets.data.items ?? []) : [];
          return (
            <>
              {card ? (
                <SupportOrderCard
                  orderNumber={card.number}
                  statusText={card.status}
                  phone={data.phone ?? null}
                  urgentCallUntil={card.until}
                  isOpenNow={data.isOpenNow ?? null}
                  mode={mode}
                  onProblem={() => newTicket({ order: card.id })}
                />
              ) : null}
              {faqs.length ? (
                <>
                  <h2 className={s.heading}>پرسش‌های متداول</h2>
                  <FaqList faqs={faqs} />
                </>
              ) : null}
              <h2 className={s.heading}>تیکت‌های من</h2>
              {!signedIn ? (
                <p className={s.intro}>برای ثبت و پیگیری تیکت وارد حساب خود شوید.</p>
              ) : tickets.status === 'loading' ? null : tickets.status === 'error' ? (
                <p className={s.alert} role="alert">
                  دریافت تیکت‌ها انجام نشد.{' '}
                  <button type="button" onClick={tickets.reload}>
                    تلاش دوباره
                  </button>
                </p>
              ) : items.length === 0 ? (
                <p className={s.intro}>هنوز تیکتی ثبت نکرده‌اید.</p>
              ) : (
                <ul aria-label="تیکت‌های من" className={s.tickets}>
                  {items.map((tk) => (
                    <li key={tk.id}>
                      <TicketRow
                        ticket={{ ...tk, status: tk.status as TicketStatus }}
                        onOpen={() => go('ticket', { id: tk.id! })}
                      />
                    </li>
                  ))}
                </ul>
              )}
              <Button size="lg" block variant="secondary" icon="plus" onClick={() => newTicket()}>
                ثبت تیکت جدید
              </Button>
              <SupportContactCard
                phone={data.phone ?? null}
                hours={(data.workingHours ?? null) as SupportHoursLike | null}
                isOpenNow={data.isOpenNow ?? null}
                nextOpenAt={data.nextOpenAt ?? null}
                mode={mode}
                onTicket={() => newTicket()}
              />
              <h2 className={s.heading}>راه‌های ارتباطی</h2>
              {contacts.length ? (
                contacts.map((c) => <ContactLink key={c.href} {...c} />)
              ) : (
                <EmptyState level={2} {...EMPTY} />
              )}
              {socials.length ? (
                <>
                  <h2 className={s.heading}>شبکه‌های اجتماعی</h2>
                  <p className={s.intro}>از اخبار، تخفیف‌ها و جشنواره‌های {BRAND.name} باخبر شوید.</p>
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
            </>
          );
        }}
      </AsyncView>
    </StaticPage>
  );
}
