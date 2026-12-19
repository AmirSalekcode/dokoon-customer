import { useState } from 'react';
import type { Order } from '@/api/types';
import { unwrap } from '@/api/useApi';
import { Button } from '@/components/base/Button';
import type { BadgeTone } from '@/components/library/Badge';
import { OrderCard } from '@/components/library/OrderCard';
import { FilterChip } from '@/components/library/FilterChip';
import { isFinal, orderMethodTitle, statusText } from '@/features/orderStatus';
import { formatNumber, toFaDigits } from '@/lib/format';
import { toast } from '@/ui/toast';
import { siteApi, useSiteSession } from '../../auth/session';
import { AsyncView } from '../../components/AsyncView/AsyncView';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { useSiteQuery } from '../../lib/useSiteQuery';
import { go, replace, useRouter } from '../../router/router';
import { buildPath } from '../../router/routes';
import s from './orders.module.css';

type Tab = 'active' | 'past';
const dateFmt = new Intl.DateTimeFormat('fa-IR', { day: 'numeric', month: 'long' });

const fetchPage = (tab: Tab, cursor?: string) =>
  unwrap(siteApi().GET('/orders', { params: { query: { tab, ...(cursor ? { cursor } : {}) } } }));

function tone(o: Order): BadgeTone {
  if (o.status === 'DELIVERED') return 'green';
  if (isFinal(o)) return 'red';
  return 'amber';
}

function itemsText(o: Order) {
  const lines = (o.lines ?? []) as unknown as { title?: string; qty?: number }[];
  return lines.map((l) => `${toFaDigits(l.qty ?? 1)}× ${l.title ?? ''}`).join('، ');
}

/** One tab's list: the first page from the query, further pages appended by cursor. */
function OrderList({ tab }: { tab: Tab }) {
  const first = useSiteQuery(() => fetchPage(tab), [tab]);
  // Later pages belong to the first page they were loaded after; a reload starts over.
  const [extra, setExtra] = useState<{ base: unknown; items: Order[]; next: string | null } | null>(null);
  const base = first.status === 'success' ? first.data : null;
  const more = extra && extra.base === base ? extra : null;
  const [loadingMore, setLoadingMore] = useState(false);

  const loadMore = async (cursor: string) => {
    setLoadingMore(true);
    try {
      const page = await fetchPage(tab, cursor);
      setExtra({
        base,
        items: [...(more?.items ?? []), ...(page.items ?? [])],
        next: page.nextCursor ?? null,
      });
    } catch {
      toast('بارگذاری سفارش‌ها انجام نشد. دوباره تلاش کنید.', 'error');
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <AsyncView
      state={first}
      isEmpty={(d) => !d.items?.length}
      empty={{
        art: 'dk-mix',
        title: tab === 'active' ? 'سفارش فعالی ندارید' : 'هنوز سفارشی تحویل نگرفته‌اید',
        text: 'از رستوران‌های شهر غذای دلخواهتان را سفارش دهید.',
        action: <Button onClick={() => go('restaurants')}>رفتن به رستوران‌ها</Button>,
      }}
    >
      {(page) => {
        const items = [...(page.items ?? []), ...(more?.items ?? [])];
        const next = more ? more.next : (page.nextCursor ?? null);
        return (
          <>
            <ul className={s.grid} aria-label={tab === 'active' ? 'سفارش‌های فعال' : 'سفارش‌های گذشته'}>
              {items.map((o) => {
                const id = o.id ?? '';
                const active = !isFinal(o);
                const rate = !active && !!o.canRate;
                return (
                  <li key={id}>
                    <OrderCard
                      order={{
                        art: o.restaurant?.coverUrl,
                        name: o.restaurant?.name ?? '',
                        no: toFaDigits(o.number ?? ''),
                        date: o.placedAt ? dateFmt.format(new Date(o.placedAt)) : '',
                        statusLabel: statusText(o),
                        statusTone: tone(o),
                        items: itemsText(o),
                        footNote: `${orderMethodTitle(o)} · ${o.payMethod === 'cash' ? 'پرداخت نقدی' : 'پرداخت آنلاین'}`,
                        total: formatNumber(o.totals?.total ?? 0),
                        actionLabel: active ? 'پیگیری' : rate ? 'امتیاز به سفارش' : undefined,
                        primary: active || rate,
                      }}
                      onOpen={() => go('track', { id })}
                      href={buildPath('track', { id })}
                      onAction={() => (rate ? go('rateorder', { id }) : go('track', { id }))}
                    />
                  </li>
                );
              })}
            </ul>
            {next ? (
              <Button variant="secondary" block disabled={loadingMore} onClick={() => void loadMore(next)}>
                سفارش‌های بیشتر
              </Button>
            ) : null}
          </>
        );
      }}
    </AsyncView>
  );
}

/**
 * `/orders?tab=active|past` (KAN-156, screen-specs §4 orders; design parity KAN-188): the design's chips
 * «فعال (n)» / «گذشته», n from the session user's `activeOrders`. The tab lives in the URL (replaced, so
 * back leaves the page); a card opens its tracking; a delivered order the server lets rate shows «امتیاز».
 */
export default function OrdersPage() {
  const query = useRouter((st) => st.match?.query);
  const tab: Tab = query?.tab === 'past' ? 'past' : 'active';
  const activeCount = useSiteSession((st) => st.user?.activeOrders ?? 0);
  const pick = (k: Tab) => replace('orders', {}, k === 'past' ? { tab: 'past' } : {});
  return (
    <PageContainer className={s.page}>
      <h1 className={s.title}>سفارش‌ها</h1>
      <div role="group" aria-label="نوع سفارش‌ها" className={s.chips}>
        <FilterChip
          label={activeCount ? `فعال (${toFaDigits(activeCount)})` : 'فعال'}
          selected={tab === 'active'}
          onPick={() => pick('active')}
        />
        <FilterChip label="گذشته" selected={tab === 'past'} onPick={() => pick('past')} />
      </div>
      <OrderList key={tab} tab={tab} />
    </PageContainer>
  );
}
