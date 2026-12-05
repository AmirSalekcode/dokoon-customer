import { unwrap } from '@/api/useApi';
import { useCart } from '@/cart/cart';
import { CouponCard } from '@/components/library/CouponCard';
import { isActive } from '@/lib/discount';
import { toast } from '@/ui/toast';
import { siteApi } from '../../auth/session';
import { AsyncView } from '../../components/AsyncView/AsyncView';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { copyText } from '../../lib/clipboard';
import { useSiteQuery } from '../../lib/useSiteQuery';
import { go } from '../../router/router';
import s from './account.module.css';

const dateFmt = new Intl.DateTimeFormat('fa-IR', { day: 'numeric', month: 'long' });

/** «استفاده»: copy the code; with a cart, apply it and continue to checkout (the server checks it there). */
async function applyCode(code: string) {
  const copied = await copyText(code);
  const cart = useCart.getState();
  if (cart.lines.length > 0) {
    cart.setPromo(code);
    go('checkout');
  } else toast(copied ? `کد ${code} کپی شد` : `کد ${code}`);
}

/** The user's codes; whether each is still valid is decided once, when they load. */
const loadPromos = async () => {
  const now = Date.now();
  const promos = await unwrap(siteApi().GET('/promos'));
  return promos.map((p) => ({ ...p, live: isActive(p.expiresAt, now) }));
};

/**
 * `/promos` (KAN-157, screen-specs §6 promos): the user's codes with their expiry. An expired code stays in
 * the list but cannot be used.
 */
export default function PromosPage() {
  const data = useSiteQuery(loadPromos, []);
  return (
    <PageContainer className={s.page}>
      <h1 className={s.title}>کدهای تخفیف</h1>
      <AsyncView
        state={data}
        isEmpty={(d) => d.length === 0}
        empty={{
          art: 'dk-mix',
          title: 'کد تخفیفی ندارید',
          text: 'کدهای تخفیف جدید این‌جا نمایش داده می‌شود.',
        }}
      >
        {(promos) => (
          <>
            <p className={s.note}>«استفاده» کد را کپی می‌کند؛ اگر سبد خرید دارید، روی آن اعمال می‌شود.</p>
            <ul className={s.grid} aria-label="کدهای تخفیف">
              {promos.map((p) => {
                const code = p.code ?? '';
                const { live } = p;
                const until = p.expiresAt
                  ? `${live ? 'اعتبار تا' : 'منقضی شده در'} ${dateFmt.format(new Date(p.expiresAt))}`
                  : '';
                return (
                  <li key={code}>
                    <CouponCard
                      badge={p.badge ?? ''}
                      title={p.title ?? ''}
                      sub={[p.sub, until].filter(Boolean).join(' · ')}
                      code={code}
                      cta={live ? 'استفاده' : 'منقضی شده'}
                      disabled={!live}
                      onUse={() => void applyCode(code)}
                    />
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </AsyncView>
    </PageContainer>
  );
}
