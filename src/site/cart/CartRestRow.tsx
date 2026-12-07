import { Art } from '@/components/primitives/Art';
import s from './cartParts.module.css';

/**
 * The design's cart restaurant row (KAN-186): picture, name and «افزودن غذا». The design's minimum-order
 * line is not built: there is no minimum order (D-89/D-151).
 */
export function CartRestRow({
  name,
  art,
  onMore,
  level = 2,
}: {
  name: string;
  art?: string;
  onMore: () => void;
  level?: 2 | 3;
}) {
  const H = level === 2 ? 'h2' : 'h3';
  return (
    <div className={s.rest}>
      <Art src={art} className={s.logo} />
      <div className={s.info}>
        <H className={s.name}>{name}</H>
      </div>
      <button type="button" className={s.more} onClick={onMore}>
        افزودن غذا
      </button>
    </div>
  );
}
