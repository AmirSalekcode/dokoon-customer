import type { RestaurantCard } from '@/api/types';
import { Badge } from '@/components/library/Badge';
import { openInPlace } from '@/components/library/cardLink';
import cl from '@/components/library/cardLink.module.css';
import { Art } from '@/components/primitives/Art';
import { Icon } from '@/components/primitives/Icon';
import { toRestaurantCardVM } from '@/features/viewmodels';
import s from './RestCard.module.css';

export interface RestCardProps {
  r: RestaurantCard;
  href: string;
  onOpen: () => void;
  /** `spot`: the large «today's pick» card with the details over the picture. */
  variant?: 'grid' | 'spot';
  /** Position in the list: picks one of the warm cover tints so neighbours differ. */
  index?: number;
}

const TINTS = 4;

/**
 * The site's image-led restaurant card (KAN-193): a big cover (real photo or the default art), rating and
 * badge over it, a «closed» band, then name, subtitle, ETA and delivery fee. Everything comes from the API
 * RestaurantCard; the title is a link stretched over the card.
 */
export function RestCard({ r, href, onOpen, variant = 'grid', index = 0 }: RestCardProps) {
  const vm = toRestaurantCardVM(r);
  const closed = r.open === false;
  const cls = [s.card, cl.card, variant === 'spot' ? s.spot : '', closed ? s.closed : '']
    .filter(Boolean)
    .join(' ');
  return (
    <article className={cls} data-tint={index % TINTS}>
      <div className={s.cover}>
        <Art src={r.coverUrl} name={r.name} className={s.art} />
        {vm.badge ? (
          <span className={s.badge}>
            <Badge text={vm.badge} tone={vm.badgeTone} />
          </span>
        ) : null}
        {vm.rating ? (
          <span className={s.rate}>
            <span aria-hidden="true" className={s.star}>
              ★
            </span>
            <span className="visually-hidden">امتیاز </span>
            {vm.rating}
            {vm.reviews ? <span className={s.reviews}>({vm.reviews})</span> : null}
          </span>
        ) : null}
        {closed ? (
          <span className={s.shut}>بسته است{r.opensNext ? ` · باز می‌شود ${r.opensNext}` : ''}</span>
        ) : null}
      </div>
      <div className={s.body}>
        <h3 className={s.name}>
          <a className={cl.link} href={href} onClick={openInPlace(onOpen)}>
            {vm.name}
          </a>
        </h3>
        <p className={s.sub}>
          {vm.sub}
          {vm.km ? ` · ${vm.km} کیلومتر` : ''}
        </p>
        <div className={s.meta}>
          {vm.eta ? (
            <span className={s.chip}>
              <Icon name="clock" size={14} />
              {vm.eta} دقیقه
            </span>
          ) : null}
          {vm.feeText ? (
            <span className={vm.free ? `${s.chip} ${s.free}` : s.chip}>
              {vm.free ? vm.feeText : `ارسال ${vm.feeText}`}
            </span>
          ) : null}
        </div>
      </div>
    </article>
  );
}
