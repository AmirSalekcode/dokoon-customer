import { toFaDigits } from '@/lib/format';
import { unwrap } from '@/api/useApi';
import { ListRow } from '@/components/library/ListRow';
import { siteApi, updateUser, useSiteSession } from '../../auth/session';
import { AsyncView } from '../../components/AsyncView/AsyncView';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { notificationUrl } from '../../lib/notificationTarget';
import { useSiteQuery } from '../../lib/useSiteQuery';
import { goUrl } from '../../router/router';
import s from './account.module.css';

const BELL = 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0';
const dateFmt = new Intl.DateTimeFormat('fa-IR', { day: 'numeric', month: 'long' });

async function markRead(body: { ids?: string[]; all?: boolean }) {
  try {
    await siteApi().POST('/notifications/read', { body });
  } catch {
    /* best effort; the next load shows the server state */
  }
}

/** Keeps the header's unread count in step without another request. */
function setUnread(n: number) {
  const user = useSiteSession.getState().user;
  if (user) updateUser({ ...user, unreadNotifications: Math.max(0, n) });
}

/**
 * `/notifications` (KAN-157, screen-specs §6): read/unread, «خواندن همه», a tap marks read and opens the
 * target only through the allowlist (`notificationUrl`). The push service is an open decision: list only.
 */
export default function NotificationsPage() {
  const data = useSiteQuery(() => unwrap(siteApi().GET('/notifications')), []);
  return (
    <PageContainer className={s.page}>
      <h1 className={s.title}>اعلان‌ها</h1>
      <AsyncView
        state={data}
        isEmpty={(d) => !d.items?.length}
        empty={{
          art: 'dk-cafe',
          title: 'اعلانی ندارید',
          text: 'اعلان‌های سفارش و پیشنهادها اینجا نمایش داده می‌شود.',
        }}
      >
        {(page) => {
          const items = page.items ?? [];
          const unread = items.filter((n) => !n.read).length;
          return (
            <>
              {unread ? (
                <button
                  type="button"
                  className={s.link}
                  onClick={async () => {
                    await markRead({ all: true });
                    setUnread(0);
                    data.reload();
                  }}
                >
                  خواندن همه
                </button>
              ) : null}
              <ul className={s.list} aria-label="اعلان‌ها">
                {items.map((n) => (
                  <li key={n.id}>
                    <ListRow
                      title={toFaDigits(n.title ?? '')}
                      sub={n.body ? toFaDigits(n.body) : undefined}
                      meta={n.createdAt ? dateFmt.format(new Date(n.createdAt)) : undefined}
                      d={BELL}
                      dot={!n.read}
                      onTap={async () => {
                        if (!n.read && n.id) {
                          await markRead({ ids: [n.id] });
                          setUnread((useSiteSession.getState().user?.unreadNotifications ?? unread) - 1);
                        }
                        const url = notificationUrl(n.target);
                        if (url) goUrl(url);
                        else data.reload();
                      }}
                    />
                  </li>
                ))}
              </ul>
            </>
          );
        }}
      </AsyncView>
    </PageContainer>
  );
}
