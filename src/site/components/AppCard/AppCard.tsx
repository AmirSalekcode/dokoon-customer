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
const DOWN = 'M12 4v11m0 0l-4-4m4 4l4-4M5 20h14';

/**
 * "Get the app" card (design v2, KAN-194): big store rows (first orange, then dark, then soft) beside a
 * phone with the Dokoon mark. Before any store link is configured, Android and iPhone tiles lead to the
 * install guide instead of an empty card.
 */
export function AppCard({ eyebrow, title, text, stores, more }: AppCardProps) {
  const moreHref = safeUrl(more?.href);
  const live = stores.flatMap((store) => {
    const href = safeUrl(store.href);
    return href ? [{ ...store, href }] : [];
  });
  return (
    <div className={s.card}>
      <div className={s.main}>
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
        {live.length > 0 ? (
          <div className={s.stores}>
            {live.map((store, i) => (
              <a
                key={store.label}
                className={s.store}
                data-tone={i}
                href={store.href}
                rel="noopener noreferrer"
              >
                <span className={s.storeName}>
                  <Icon d={DOWN} size={18} />
                  {store.label}
                </span>
                {store.sub ? <small>{store.sub}</small> : null}
              </a>
            ))}
          </div>
        ) : moreHref ? (
          <div className={s.platforms}>
            {/* Each platform opens its own tab of the install guide (KAN-198). */}
            <a className={s.platform} href={`${moreHref}-android`}>
              <b>نصب روی اندروید</b>
              <small>بازار، مایکت یا APK</small>
            </a>
            <a className={s.platform} href={`${moreHref}-ios`}>
              <b>نصب روی آیفون</b>
              <small>افزودن به صفحه‌ی اصلی</small>
            </a>
          </div>
        ) : null}
        {more && moreHref ? (
          <a className={s.more} href={moreHref}>
            {more.label}
          </a>
        ) : null}
      </div>
      <div className={s.phone} aria-hidden="true">
        <span className={s.notch} />
        <svg viewBox="0 0 253 251" className={s.mark} focusable="false">
          <use href="#dk-mark" />
        </svg>
        <span className={s.bar} />
        <span className={`${s.bar} ${s.short}`} />
      </div>
    </div>
  );
}
