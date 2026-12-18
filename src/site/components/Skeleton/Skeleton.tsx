import type { RouteName } from '../../router/routes';
import s from './Skeleton.module.css';

/** Page shapes (KAN-239): card grid, restaurant page, text page, list of rows, order detail. */
export type SkeletonVariant = 'grid' | 'restaurant' | 'page' | 'list' | 'detail';

const GRID: RouteName[] = ['restaurants', 'search', 'offers', 'campaign', 'favs', 'home'];
const PAGE: RouteName[] = [
  'about',
  'terms',
  'privacy',
  'cookies',
  'faq',
  'support',
  'social',
  'install',
  'apply',
  'login',
  'otp',
  'setup',
  'rolemis',
  'noowner',
  'restinfo',
  'editprof',
  'settings',
  'invite',
  'rateapp',
  'newticket',
  'ticket',
];
const DETAIL: RouteName[] = [
  'track',
  'paid',
  'payfail',
  'payreturn',
  'gateway',
  'checkout',
  'cart',
  'cancel',
  'report',
];

/** The skeleton shaped like the page being opened. */
export function skeletonFor(name: RouteName | undefined): SkeletonVariant {
  if (!name) return 'list';
  if (name === 'restaurant') return 'restaurant';
  if (GRID.includes(name)) return 'grid';
  if (PAGE.includes(name)) return 'page';
  if (DETAIL.includes(name)) return 'detail';
  return 'list';
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const Bone = ({ className }: { className?: string }) => <span className={`${s.bone} ${className ?? ''}`} />;

function Card() {
  return (
    <span className={s.card}>
      <Bone className={s.cover} />
      <span className={s.cardBody}>
        <Bone className={s.line} />
        <Bone className={`${s.line} ${s.short}`} />
        <span className={s.chips}>
          <Bone className={s.chip} />
          <Bone className={s.chip} />
        </span>
      </span>
    </span>
  );
}

function Row() {
  return (
    <span className={s.row}>
      <Bone className={s.avatar} />
      <span className={s.rowText}>
        <Bone className={s.line} />
        <Bone className={`${s.line} ${s.short}`} />
      </span>
    </span>
  );
}

/**
 * Shimmering placeholder in the shape of the page that is loading (KAN-239). One busy status for
 * assistive technology; the shimmer stops under reduced motion.
 */
export function Skeleton({ variant = 'list', inset = true }: { variant?: SkeletonVariant; inset?: boolean }) {
  return (
    <div
      className={inset ? `${s.sk} ${s.inset}` : s.sk}
      role="status"
      aria-busy="true"
      aria-label="در حال بارگذاری"
      data-skeleton={variant}
    >
      {variant === 'grid' ? (
        <>
          <Bone className={s.band} />
          <span className={s.pills}>
            {range(6).map((i) => (
              <Bone key={i} className={s.pill} />
            ))}
          </span>
          <span className={s.grid}>
            {range(6).map((i) => (
              <Card key={i} />
            ))}
          </span>
        </>
      ) : null}
      {variant === 'restaurant' ? (
        <span className={s.restaurant}>
          <span className={s.restMain}>
            <Bone className={s.banner} />
            <span className={s.info}>
              <span className={s.row}>
                <Bone className={s.avatar} />
                <span className={s.rowText}>
                  <Bone className={s.line} />
                  <Bone className={`${s.line} ${s.short}`} />
                </span>
              </span>
              <span className={s.stats}>
                {range(3).map((i) => (
                  <Bone key={i} className={s.stat} />
                ))}
              </span>
            </span>
            <span className={s.pills}>
              {range(4).map((i) => (
                <Bone key={i} className={s.pill} />
              ))}
            </span>
            <span className={s.foods}>
              {range(4).map((i) => (
                <span key={i} className={s.food}>
                  <span className={s.rowText}>
                    <Bone className={s.line} />
                    <Bone className={`${s.line} ${s.short}`} />
                    <Bone className={`${s.line} ${s.tiny}`} />
                  </span>
                  <Bone className={s.thumb} />
                </span>
              ))}
            </span>
          </span>
          <Bone className={s.cartCol} />
        </span>
      ) : null}
      {variant === 'page' ? (
        <span className={s.page}>
          <Bone className={s.title} />
          {['', s.long, '', s.short, s.long, ''].map((w, i) => (
            <Bone key={i} className={`${s.line} ${w}`} />
          ))}
          <Bone className={s.block} />
        </span>
      ) : null}
      {variant === 'list' ? (
        <span className={s.list}>
          <Bone className={s.title} />
          {range(5).map((i) => (
            <Row key={i} />
          ))}
        </span>
      ) : null}
      {variant === 'detail' ? (
        <span className={s.list}>
          <Bone className={s.title} />
          <span className={s.panel}>
            <span className={s.steps}>
              {range(4).map((i) => (
                <Bone key={i} className={s.dot} />
              ))}
            </span>
            <Bone className={s.line} />
            <Bone className={`${s.line} ${s.short}`} />
          </span>
          <Row />
          <Row />
        </span>
      ) : null}
    </div>
  );
}
