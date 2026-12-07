import { useEffect } from 'react';
import { Button } from '@/components/base/Button';
import { EmptyState } from '@/components/library/EmptyState';
import { Skeleton } from '../../components/Skeleton/Skeleton';
import { SelectCard } from '@/components/library/SelectCard';
import { Icon, ICONS } from '@/components/primitives/Icon';
import { toast } from '@/ui/toast';
import { useSiteAddresses } from '../../addresses/useSiteAddresses';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { SiteErrorPage } from '../../errors/SiteErrorPage';
import { SiteConfirm } from '../../overlay/SiteConfirm';
import { useOverlay } from '../../overlay/useOverlay';
import { closeOverlay, go, openOverlay } from '../../router/router';
import s from './addresses.module.css';

/** `/addresses` (KAN-152, screen-specs §6): the list, choosing the default, add, delete after a confirmation. */
export default function AddressesPage() {
  const { list, loaded, failed, selectedId, select, load, remove } = useSiteAddresses();
  const { overlay } = useOverlay();

  useEffect(() => {
    void useSiteAddresses.getState().load();
  }, []);

  const add = (
    <Button size="lg" block onClick={() => go('addaddr')}>
      افزودن آدرس جدید
    </Button>
  );
  const removing = overlay?.kind === 'delconfirm' ? list.find((a) => a.id === overlay.value) : null;

  return (
    <PageContainer className={s.page}>
      <h1 className={s.title}>آدرس‌های من</h1>
      {!loaded ? (
        <Skeleton variant="list" inset={false} />
      ) : failed ? (
        <SiteErrorPage kind="e500" onRetry={() => void load()} />
      ) : list.length === 0 ? (
        <EmptyState
          art="dk-mix"
          title="هنوز آدرسی ثبت نکرده‌اید"
          text="آدرس تحویل را یک‌بار ثبت کنید تا سفارش بعدی سریع‌تر شود."
          action={add}
          level={2}
        />
      ) : (
        <>
          <ul className={s.list} aria-label="آدرس‌های من">
            {list.map((a) => (
              <li key={a.id} className={s.row}>
                <SelectCard
                  radio
                  title={a.title ?? ''}
                  sub={a.fullText}
                  icon={a.title === 'محل کار' ? ICONS.bag : ICONS.home}
                  selected={a.id === selectedId}
                  onPick={() => a.id && select(a.id)}
                />
                <button
                  type="button"
                  className={s.del}
                  aria-label={`حذف ${a.title ?? ''}`}
                  onClick={() => a.id && openOverlay('delconfirm', a.id)}
                >
                  <Icon name="trash" />
                </button>
              </li>
            ))}
          </ul>
          <div className={s.dock}>{add}</div>
        </>
      )}
      {removing?.id ? (
        <SiteConfirm
          title="حذف آدرس؟"
          text={`آدرس «${removing.title ?? ''}» حذف شود؟`}
          confirmLabel="حذف"
          danger
          onConfirm={() => {
            const id = removing.id!;
            closeOverlay();
            void remove(id).then((ok) => !ok && toast('حذف آدرس انجام نشد. دوباره تلاش کنید.', 'error'));
          }}
          onCancel={closeOverlay}
        />
      ) : null}
    </PageContainer>
  );
}
