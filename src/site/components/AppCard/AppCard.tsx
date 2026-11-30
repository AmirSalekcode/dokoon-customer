import { Icon } from '@/components/primitives/Icon';
import { safeUrl } from '@/site/lib/safeUrl';
import s from './AppCard.module.css';

export interface AppCardProps {
  eyebrow: string;
  title: string;
  text: string;
  /** Download places; one without a safe address is not shown. */
  stores: { label: string; sub?: string; href: string }[];
  more?: { label: string; href: string };
}

const PHONE = 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2';

/** "Get the app" card. */
export function AppCard({ eyebrow, title, text, stores, more }: AppCardProps) {
  const moreHref = safeUrl(more?.href);
  return (
    <div className={s.card}>
      <div className={s.head}>
        <span className={s.icon}>
          <Icon d={PHONE} size={26} />
        </span>
        <div>
          <small className={s.muted}>{eyebrow}</small>
          <h2 className={s.title}>{title}</h2>
        </div>
      </div>
      <p className={s.muted}>{text}</p>
      <div className={s.stores}>
        {stores.map((store) => {
          const href = safeUrl(store.href);
          return href ? (
            <a key={store.label} className={s.store} href={href} rel="noopener noreferrer">
              <span>{store.label}</span>
              {store.sub ? <small>{store.sub}</small> : null}
            </a>
          ) : null;
        })}
      </div>
      {more && moreHref ? (
        <a className={s.more} href={moreHref}>
          {more.label}
        </a>
      ) : null}
    </div>
  );
}
